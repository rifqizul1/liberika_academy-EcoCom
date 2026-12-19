// EcoCom firmware configuration.
// Copy this file to include/config.h and edit it; config.h is git-ignored so
// your WiFi / MQTT credentials stay local. Without config.h the build falls
// back to these placeholder values.
#pragma once

// --- Network ---------------------------------------------------------------
#define WIFI_SSID "rifqizul"
#define WIFI_PASSWORD "1234554321"

#define MQTT_HOST "10.86.69.223"  // IP of the computer running Mosquitto + EcoCom backend
#define MQTT_PORT 1883
#define MQTT_USER ""               // leave empty if the broker allows anonymous clients
#define MQTT_PASSWORD ""
#define MQTT_PREFIX "ecocom/composter-1"  // must equal ECOCOM_MQTT_PREFIX on the backend

// --- Pins ------------------------------------------------------------------
#define PIN_DS18B20 18     // DS18B20 data (4.7k pull-up to 3.3V)
#define PIN_SOIL 34        // capacitive soil moisture analog out (ADC1 pin: works with WiFi on)
#define PIN_MOTOR_RPWM 26  // BTS7960 RPWM: PWM, direction 1 (the stirring direction)
#define PIN_MOTOR_LPWM 27  // BTS7960 LPWM: PWM, direction 2 (held LOW)
                           // BTS7960 R_EN and L_EN are tied to 3.3V (always enabled)
#define MOTOR_PWM_DUTY 25 // fallback motor speed (0-255) when a command carries no "speed"; set speeds in the dashboard
#define PIN_PUMP_RELAY 23  // relay module input driving the water pump
#define PUMP_RELAY_ACTIVE_LOW true  // most blue relay boards switch ON when the input is LOW

// --- LCD 16x2 I2C (PCF8574 backpack) -----------------------------------------
#define PIN_LCD_SDA 21
#define PIN_LCD_SCL 22
#define LCD_I2C_ADDR 0  // 0 = auto-detect (tries 0x27 then 0x3F); or set e.g. 0x27

// --- Soil moisture sensor ------------------------------------------------------
// false = probe not wired yet: moisture is reported as "no sensor" instead of
// reading a floating pin (which returns random values).
#define SOIL_SENSOR_CONNECTED true

// Calibration (raw ADC readings)
// Read the raw value printed on the serial monitor with the probe in dry air
// and then in a glass of water, and put them here.
#define SOIL_RAW_DRY 2426  // measured: probe in dry air
#define SOIL_RAW_WET 976   // measured: probe in water up to the line

// --- Device-level safety -----------------------------------------------------
#define MOTOR_MAX_RUN_S 600         // hard cap per run, regardless of the command
#define PUMP_MAX_RUN_S 60
#define PUMP_CUTOFF_MOISTURE 85.0f  // refuse to water compost that is already this wet

#define TELEMETRY_INTERVAL_MS 5000  // backend marks the device offline after 20 s without data
