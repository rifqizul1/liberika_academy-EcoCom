// EcoCom ESP32 firmware
//
// Reads compost temperature (DS18B20) and moisture (capacitive sensor), drives the
// stirring motor (motor driver) and water pump (relay), shows status on a 16x2 I2C
// LCD, and talks to the EcoCom backend over MQTT:
//
//   <prefix>/telemetry  -> {"temperature":52.3,"moisture":47.1,"motor":false,"pump":false,"rssi":-61}
//   <prefix>/status     -> "online" / "offline" (retained, offline is the MQTT Last Will)
//   <prefix>/cmd        <- {"actuator":"pump","state":"on","duration_s":10}
//                          motor ON adds "speed" (PWM 1-255) and "profile" ("stir"/"chop")
//
// Device-level protection (independent of the backend):
//   * every run is capped (MOTOR_MAX_RUN_S / PUMP_MAX_RUN_S) and switched off locally;
//   * all actuators stop immediately when the MQTT connection is lost;
//   * the pump refuses to start when the compost is already wet;
//   * actuators are forced OFF at boot.

#include <Arduino.h>
#include <ArduinoJson.h>
#include <DallasTemperature.h>
#include <OneWire.h>
#include <LiquidCrystal_I2C.h>
#include <PubSubClient.h>
#include <WiFi.h>
#include <Wire.h>

#if __has_include("config.h")
#include "config.h"
#else
#warning "include/config.h not found: using config.example.h placeholders (copy it and set WiFi/MQTT)"
#include "config.example.h"
#endif

static const String TOPIC_TELEMETRY = String(MQTT_PREFIX) + "/telemetry";
static const String TOPIC_STATUS = String(MQTT_PREFIX) + "/status";
static const String TOPIC_CMD = String(MQTT_PREFIX) + "/cmd";

WiFiClient net;
PubSubClient mqtt(net);
OneWire oneWire(PIN_DS18B20);
DallasTemperature ds18b20(&oneWire);

LiquidCrystal_I2C* lcd = nullptr;  // null when no LCD answered on the I2C bus
uint32_t lastLcdMs = 0;

float lastTemperature = NAN;
float lastMoisture = NAN;
uint32_t lastTelemetryMs = 0;
uint32_t lastMqttAttemptMs = 0;

// ---------------------------------------------------------------- actuators
uint8_t motorDuty = MOTOR_PWM_DUTY;  // speed of the current motor run, set by each ON command
bool motorChop = false;              // current work profile (blade swapped by hand); for the LCD only

void driveMotor(bool on) {
  // BTS7960: PWM on RPWM turns one way, LPWM stays LOW. Both LOW = coast to stop.
  digitalWrite(PIN_MOTOR_LPWM, LOW);
  analogWrite(PIN_MOTOR_RPWM, on ? motorDuty : 0);
}

void drivePump(bool on) {
  bool level = PUMP_RELAY_ACTIVE_LOW ? !on : on;
  digitalWrite(PIN_PUMP_RELAY, level ? HIGH : LOW);
}

struct Actuator {
  const char* name;
  uint32_t maxRunMs;
  void (*drive)(bool);
  bool on;
  uint32_t startedAt;
  uint32_t durationMs;
};

Actuator motor = {"motor", MOTOR_MAX_RUN_S * 1000UL, driveMotor, false, 0, 0};
Actuator pump = {"pump", PUMP_MAX_RUN_S * 1000UL, drivePump, false, 0, 0};

void setActuator(Actuator& a, bool on, uint32_t durationS, const char* reason) {
  if (on) {
    uint32_t ms = min<uint32_t>(durationS * 1000UL, a.maxRunMs);
    if (ms == 0) return;
    a.startedAt = millis();
    a.durationMs = ms;
  }
  if (a.on != on) Serial.printf("[%s] %s (%s)\n", a.name, on ? "ON" : "OFF", reason);
  a.on = on;
  a.drive(on);
}

void stopAll(const char* reason) {
  setActuator(motor, false, 0, reason);
  setActuator(pump, false, 0, reason);
}

void enforceRunLimits() {
  uint32_t now = millis();
  for (Actuator* a : {&motor, &pump}) {
    if (a->on && now - a->startedAt >= a->durationMs) setActuator(*a, false, 0, "duration elapsed");
  }
}

// ------------------------------------------------------------------ sensors
float readTemperature() {
  ds18b20.requestTemperatures();  // ~750 ms at 12-bit resolution
  float t = ds18b20.getTempCByIndex(0);
  // -127 = sensor missing; 85 = power-on reset value, i.e. no valid conversion.
  if (t == DEVICE_DISCONNECTED_C || t == 85.0f) {
    Serial.println("[temp] no valid reading (check DS18B20 wiring / pull-up)");
    return NAN;
  }
  Serial.printf("[temp] %.2f C\n", t);
  return t;
}

float readMoisture() {
  if (!SOIL_SENSOR_CONNECTED) return NAN;
  uint32_t sum = 0;
  for (int i = 0; i < 16; i++) {
    sum += analogRead(PIN_SOIL);
    delay(2);
  }
  float raw = sum / 16.0f;
  float pct = (SOIL_RAW_DRY - raw) * 100.0f / (SOIL_RAW_DRY - SOIL_RAW_WET);
  Serial.printf("[soil] raw=%.0f -> %.1f%%\n", raw, pct);
  return constrain(pct, 0.0f, 100.0f);
}

// ---------------------------------------------------------------------- LCD
bool i2cPresent(uint8_t addr) {
  Wire.beginTransmission(addr);
  return Wire.endTransmission() == 0;
}

void setupLcd() {
  Wire.begin(PIN_LCD_SDA, PIN_LCD_SCL);
  uint8_t addr = LCD_I2C_ADDR;
  if (addr == 0) addr = i2cPresent(0x27) ? 0x27 : i2cPresent(0x3F) ? 0x3F : 0;
  if (addr == 0 || !i2cPresent(addr)) {
    Serial.println("[lcd] not found on I2C (check SDA/SCL wiring and address)");
    return;
  }
  lcd = new LiquidCrystal_I2C(addr, 16, 2);
  lcd->init();
  lcd->backlight();
  lcd->setCursor(0, 0);
  lcd->print("EcoCom          ");
  lcd->setCursor(0, 1);
  lcd->print("Starting...     ");
  Serial.printf("[lcd] found at 0x%02X\n", addr);
}

// Writes a full 16-char line (padding overwrites old text without clear() flicker).
void lcdLine(uint8_t row, const char* text) {
  char buf[17];
  snprintf(buf, sizeof(buf), "%-16s", text);
  lcd->setCursor(0, row);
  lcd->print(buf);
}

void updateLcd() {
  if (lcd == nullptr) return;
  char line[24];  // lcdLine() trims to 16 chars
  char t[8], m[6];
  if (isnan(lastTemperature)) snprintf(t, sizeof(t), "--.-");
  else snprintf(t, sizeof(t), "%.1f", lastTemperature);
  if (isnan(lastMoisture)) snprintf(m, sizeof(m), "--");
  else snprintf(m, sizeof(m), "%.0f", lastMoisture);
  snprintf(line, sizeof(line), "T:%s%cC M:%s%%", t, (char)223, m);  // 223 = degree sign on HD44780
  lcdLine(0, line);

  uint32_t now = millis();
  if (pump.on) {
    snprintf(line, sizeof(line), "Pump ON  %lus", (unsigned long)((pump.durationMs - (now - pump.startedAt)) / 1000 + 1));
  } else if (motor.on) {
    snprintf(line, sizeof(line), "%s %lus", motorChop ? "Cacah" : "Aduk", (unsigned long)((motor.durationMs - (now - motor.startedAt)) / 1000 + 1));
  } else if (WiFi.status() != WL_CONNECTED) {
    snprintf(line, sizeof(line), "WiFi connecting");
  } else if (!mqtt.connected()) {
    snprintf(line, sizeof(line), "MQTT connecting");
  } else {
    snprintf(line, sizeof(line), "Online   idle");
  }
  lcdLine(1, line);
}

// --------------------------------------------------------------------- MQTT
void publishTelemetry() {
  JsonDocument doc;
  if (isnan(lastTemperature)) doc["temperature"] = nullptr;  // backend logs it as a sensor error
  else doc["temperature"] = roundf(lastTemperature * 10) / 10;
  if (isnan(lastMoisture)) doc["moisture"] = nullptr;
  else doc["moisture"] = roundf(lastMoisture * 10) / 10;
  doc["motor"] = motor.on;
  doc["pump"] = pump.on;
  doc["rssi"] = WiFi.RSSI();
  char buf[192];
  size_t n = serializeJson(doc, buf);
  mqtt.publish(TOPIC_TELEMETRY.c_str(), reinterpret_cast<const uint8_t*>(buf), n, false);
}

void onMessage(char* topic, byte* payload, unsigned int length) {
  JsonDocument doc;
  if (deserializeJson(doc, payload, length)) {
    Serial.println("[cmd] invalid JSON ignored");
    return;
  }
  const char* name = doc["actuator"] | "";
  const char* state = doc["state"] | "";
  uint32_t duration = doc["duration_s"] | 0;

  Actuator* a = strcmp(name, "motor") == 0 ? &motor : strcmp(name, "pump") == 0 ? &pump : nullptr;
  if (a == nullptr) return;

  bool on = strcmp(state, "on") == 0;
  if (on && a == &motor && !motor.on) {
    // Read as int before clamping so out-of-range values cannot wrap around in uint8_t.
    int speed = doc["speed"] | (int)MOTOR_PWM_DUTY;
    motorDuty = constrain(speed, 1, 255);
    motorChop = strcmp(doc["profile"] | "stir", "chop") == 0;
  }
  if (on && a == &pump && !isnan(lastMoisture) && lastMoisture >= PUMP_CUTOFF_MOISTURE) {
    Serial.println("[pump] refused: compost already wet");
  } else {
    setActuator(*a, on, duration, "command");
  }
  publishTelemetry();  // report the real state right away so the dashboard stays in sync
}

void logWifiChanges() {
  static int last = -1;  // -1 = unknown, so the first state is always logged
  int connected = WiFi.status() == WL_CONNECTED;
  if (connected == last) return;
  last = connected;
  if (connected) Serial.printf("[wifi] connected to \"%s\", IP %s\n", WIFI_SSID, WiFi.localIP().toString().c_str());
  else Serial.printf("[wifi] not connected to \"%s\" (retrying)\n", WIFI_SSID);
}

void ensureMqtt() {
  if (mqtt.connected() || WiFi.status() != WL_CONNECTED) return;
  if (millis() - lastMqttAttemptMs < 5000) return;
  lastMqttAttemptMs = millis();

  String clientId = "ecocom-esp32-" + String((uint32_t)ESP.getEfuseMac(), HEX);
  const char* user = strlen(MQTT_USER) ? MQTT_USER : nullptr;
  const char* pass = strlen(MQTT_PASSWORD) ? MQTT_PASSWORD : nullptr;
  Serial.printf("[mqtt] connecting to %s:%d ...\n", MQTT_HOST, MQTT_PORT);
  if (mqtt.connect(clientId.c_str(), user, pass, TOPIC_STATUS.c_str(), 1, true, "offline")) {
    mqtt.publish(TOPIC_STATUS.c_str(), "online", true);
    mqtt.subscribe(TOPIC_CMD.c_str(), 1);
    Serial.println("[mqtt] connected");
  } else {
    Serial.printf("[mqtt] failed, state=%d\n", mqtt.state());
  }
}

// -------------------------------------------------------------------- setup
void setup() {
  // Actuators OFF before anything else.
  pinMode(PIN_MOTOR_RPWM, OUTPUT);
  pinMode(PIN_MOTOR_LPWM, OUTPUT);
  pinMode(PIN_PUMP_RELAY, OUTPUT);
  driveMotor(false);
  drivePump(false);

  Serial.begin(115200);
  Serial.println("\nEcoCom firmware starting");

  analogReadResolution(12);
  analogSetPinAttenuation(PIN_SOIL, ADC_11db);
  ds18b20.begin();
  setupLcd();

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMessage);
  mqtt.setBufferSize(512);
  mqtt.setSocketTimeout(3);
}

void loop() {
  enforceRunLimits();

  logWifiChanges();
  ensureMqtt();
  if (mqtt.connected()) {
    mqtt.loop();
  } else if (motor.on || pump.on) {
    stopAll("MQTT connection lost");
  }

  if (millis() - lastTelemetryMs >= TELEMETRY_INTERVAL_MS) {
    lastTelemetryMs = millis();
    lastTemperature = readTemperature();
    lastMoisture = readMoisture();
    if (mqtt.connected()) publishTelemetry();
  }

  if (millis() - lastLcdMs >= 1000) {
    lastLcdMs = millis();
    updateLcd();
  }
}
