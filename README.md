# EcoCom: IoT Smart Composter

Proyek ini berisi tiga bagian yang saling terhubung:

```
ESP32 (firmware PlatformIO)  ──MQTT──▶  Broker (Mosquitto)  ──▶  FastAPI backend  ──REST/WebSocket──▶  React dashboard
     src/main.cpp                                                dashboard/backend               dashboard/frontend
```

| Bagian | Lokasi | Teknologi |
|---|---|---|
| Firmware ESP32 | `src/`, `include/`, `platformio.ini` | PlatformIO, Arduino, PubSubClient, ArduinoJson, DallasTemperature, LiquidCrystal_I2C |
| Backend | `dashboard/backend/` | Python FastAPI, WebSocket, SQLite, aiomqtt |
| Dashboard | `dashboard/frontend/` | React, TypeScript, Vite, Tailwind, shadcn/ui, Recharts, Lucide |

Semua berjalan lokal: tanpa cloud dan tanpa login. Secara default backend memakai **mock data** (simulator), dan dashboard menampilkan label **MOCK MODE**.

---

## Cara cepat

```bash
./start.sh          # data asli dari ESP32 via MQTT
./start.sh mock     # data simulasi, tanpa ESP32
```

Satu perintah ini menyiapkan semuanya: environment Python, build dashboard (bila perlu), **broker MQTT bawaan** (amqtt) di port 1883, lalu backend. Setelah itu muncul link untuk laptop (`Local`) dan HP (`Network`). Tekan Ctrl+C untuk mematikan semuanya.

Jika Mosquitto sudah berjalan di port 1883, script memakainya alih-alih broker bawaan. Bagian di bawah menjelaskan langkah manualnya.

### Windows (PowerShell)

Butuh **Python 3.11+** (centang "Add to PATH" saat instalasi) dan **Node.js LTS**. Dari folder project:

```powershell
.\start.ps1          # data asli dari ESP32 via MQTT
.\start.ps1 mock     # data simulasi, tanpa ESP32
```

Jika muncul pesan *running scripts is disabled*, jalankan sekali dengan
`powershell -ExecutionPolicy Bypass -File .\start.ps1`. Saat Windows Firewall bertanya, izinkan Python untuk jaringan **Private** agar ESP32 (port 1883) dan HP (port 8000) bisa terhubung. Jangan lupa mengisi `MQTT_HOST` di `include/config.h` dengan IP laptop Windows (lihat `ipconfig`).

---

## 1. Menjalankan dashboard (mock mode)

Prasyarat: Python 3.11+ dan Node.js 20+.

### Backend

```bash
cd dashboard/backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python -m app                      # opsi: --port 8000 --host 0.0.0.0
```

Saat start, backend menampilkan alamat yang bisa dibuka:

```
  ➜  Local:   http://localhost:8000/
  ➜  Network: http://192.168.1.10:8000/   (open this on your phone)
```

Perintah `uvicorn app.main:app --host 0.0.0.0 --port 8000` tetap bisa dipakai, tapi tidak menampilkan alamat Network.

Saat pertama kali dijalankan dalam mock mode, database `ecocom.db` diisi histori simulasi selama 7 hari supaya grafik langsung punya data.
Dokumentasi API interaktif tersedia di http://localhost:8000/docs.

### Frontend (mode development)

```bash
cd dashboard/frontend
npm install
npm run dev
```

Buka http://localhost:5173. Vite meneruskan `/api` dan `/ws` ke backend di port 8000.

### Akses dari smartphone

1. Pastikan HP dan komputer terhubung ke Wi-Fi yang sama.
2. Cari IP lokal komputer (`ip addr` / `ipconfig`), misalnya `192.168.1.10`. Output `npm run dev` juga menampilkannya di baris *Network*.
3. Buka `http://192.168.1.10:5173` di browser HP.
4. Jika tidak bisa terbuka, izinkan port 5173 dan 8000 di firewall komputer.

### Mode produksi (satu port)

```bash
cd dashboard/frontend && npm run build      # menghasilkan dashboard/frontend/dist
cd ../backend && python -m app
```

Backend otomatis menyajikan dashboard hasil build. Buka alamat **Network** yang tampil saat start (contoh `http://192.168.1.10:8000`) di HP.

---

## 2. Konfigurasi backend

Semua konfigurasi diatur lewat environment variable:

| Variabel | Default | Keterangan |
|---|---|---|
| `ECOCOM_DATA_SOURCE` | `mock` | `mock` = simulator, `mqtt` = ESP32 asli |
| `ECOCOM_DB_PATH` | `dashboard/backend/ecocom.db` | Lokasi database SQLite |
| `ECOCOM_MQTT_HOST` | `localhost` | Alamat broker MQTT |
| `ECOCOM_MQTT_PORT` | `1883` | Port broker |
| `ECOCOM_MQTT_USERNAME` / `ECOCOM_MQTT_PASSWORD` | kosong | Kredensial broker (opsional) |
| `ECOCOM_MQTT_PREFIX` | `ecocom/composter-1` | Prefix topik, harus sama dengan `MQTT_PREFIX` di firmware |
| `ECOCOM_MOCK_DROPOUTS` | `1` | Simulasikan ESP32 sesekali terputus (`0` untuk mematikan) |

Konstanta yang jarang diubah ada di `dashboard/backend/app/config.py`: device timeout 20 detik, interval penyimpanan 10 detik, retensi data 30 hari, serta batas maksimum sekali jalan (motor 600 detik, pompa 60 detik).

Parameter otomatisasi (threshold kelembapan 40%, pompa 10 detik, jeda 15 menit, interval dan durasi pengadukan) bisa diubah dari halaman **Automation Settings** dan disimpan di SQLite.

---

## 3. Menghubungkan ESP32 asli (MQTT)

### a. Jalankan broker MQTT di komputer

```bash
# Arch: sudo pacman -S mosquitto   |  Debian/Ubuntu: sudo apt install mosquitto
mosquitto -c /dev/stdin <<< $'listener 1883 0.0.0.0\nallow_anonymous true'
```

> `allow_anonymous true` hanya cocok untuk jaringan rumah/lab yang tepercaya. Untuk keamanan lebih, buat user dengan `mosquitto_passwd` lalu isi `MQTT_USER`/`MQTT_PASSWORD` dan `ECOCOM_MQTT_USERNAME`/`ECOCOM_MQTT_PASSWORD`.

### b. Flash firmware

```bash
cp include/config.example.h include/config.h   # isi WiFi, IP broker, pin, kalibrasi
pio run -t upload
pio device monitor                              # 115200 baud
```

Wiring default (bisa diubah di `include/config.h`):

| Komponen | Pin ESP32 |
|---|---|
| DS18B20 data (pull-up 4.7kΩ ke 3.3V) | GPIO 18 |
| LCD 16x2 I2C (PCF8574) SDA / SCL | GPIO 21 / 22 |
| Capacitive soil moisture (AOUT) | GPIO 34 |
| Motor driver BTS7960 RPWM / LPWM | GPIO 26 / 27 |
| BTS7960 R_EN / L_EN | 3.3V |
| BTS7960 VCC / GND | 3.3V / GND (ground bersama dengan ESP32; VCC 5V membuat sinyal 3.3V ESP32 tidak terbaca) |
| BTS7960 B+ / B- | Power supply motor 12V |
| Relay pompa | GPIO 23 (active-LOW) |

**LCD:** baris 1 menampilkan suhu dan kelembapan, baris 2 menampilkan status (pompa ON, motor `Cacah`/`Aduk` beserta sisa waktu, koneksi WiFi/MQTT). Alamat I2C dideteksi otomatis (0x27 atau 0x3F); jika LCD tidak ditemukan, serial monitor menampilkan pesan `[lcd] not found` dan firmware tetap berjalan.

**Kalibrasi sensor kelembapan:** serial monitor menampilkan nilai `raw`. Catat nilainya saat probe di udara kering (`SOIL_RAW_DRY`) dan saat dicelup ke air (`SOIL_RAW_WET`).

### c. Jalankan backend dalam mode MQTT

```bash
ECOCOM_DATA_SOURCE=mqtt ECOCOM_MQTT_HOST=localhost python -m app
```

Frontend tidak perlu diubah. Label MOCK MODE akan hilang dan indikator berubah menjadi `Live · MQTT`.

### Kontrak topik MQTT

| Topik | Arah | Payload |
|---|---|---|
| `<prefix>/telemetry` | ESP32 → backend | `{"temperature":52.3,"moisture":47.1,"motor":false,"pump":false}` |
| `<prefix>/status` | ESP32 → backend | `online` / `offline` (retained, `offline` = Last Will) |
| `<prefix>/cmd` | backend → ESP32 | `{"actuator":"pump","state":"on","duration_s":10}`; motor ON juga membawa `"speed":40,"profile":"chop"` |

---

## 4. Logika kontrol dan keselamatan

Logika otomatisasi berjalan di **backend**, sedangkan proteksi terakhir ada di **ESP32**. Frontend hanya mengirim perintah.

**Backend** (`dashboard/backend/app/controller.py`):
- Tombol ON manual ditolak (HTTP 409) selama aktuator dalam mode Automatic, sehingga kontrol manual dan otomatis tidak pernah bentrok. Tombol OFF selalu diterima.
- Setiap aktuator yang menyala punya durasi terbatas, lalu dimatikan otomatis oleh backend.
- Mengganti mode akan menghentikan aktuator yang sedang berjalan.
- Perintah ditolak saat ESP32 offline (tidak ada telemetri selama 20 detik, atau Last Will `offline`).
- Status aktuator diselaraskan dengan status yang dilaporkan perangkat. Jika perangkat menolak atau mematikan aktuator, backend mengikutinya. Jika aktuator menyala tanpa perintah, backend mengirim OFF.
- Otomatisasi pompa: jika kelembapan < threshold, pompa menyala `run_s` detik, lalu backend menunggu `wait_min` menit sebelum mengevaluasi ulang. Siklus ini diulang sampai kelembapan ≥ threshold.
- Otomatisasi motor: mengaduk (mode Aduk, kecepatan `stir_speed`) selama `run_s` detik setiap `interval_min` menit.
- Mode kerja motor: **Aduk** (`stir_speed`, bawaan PWM 25) dan **Cacah** (`chop_speed`, bawaan PWM 40), disetel di halaman Automation. Pisau diganti secara manual; Cacah hanya dijalankan manual dari halaman Control.

**ESP32** (`src/main.cpp`), tetap aman meski backend mati:
- Batas waktu maksimum per jalan di level perangkat (motor 600 detik, pompa 60 detik).
- Semua aktuator dimatikan saat koneksi MQTT terputus.
- Pompa menolak menyala bila kompos sudah basah (≥ 85%).
- Semua aktuator dipaksa OFF saat boot.

---

## 5. Endpoint API

| Method | Endpoint | Keterangan |
|---|---|---|
| GET | `/api/sensors/latest` | Pembacaan terakhir + penilaian status |
| GET | `/api/sensors/history?range=1h\|6h\|12h\|24h\|7d` | Data grafik + min/max/avg |
| GET | `/api/sensors/readings?start&end&limit&offset` | Data mentah dengan timestamp |
| GET | `/api/sensors/export?start&end` | Ekspor CSV pembacaan sensor |
| GET | `/api/device/status` | Status ESP32, motor, pompa |
| POST | `/api/device/motor`, `/api/device/pump` | `{"action":"on"\|"off","mode":"auto"\|"manual","duration_s":10}`; motor juga menerima `"profile":"stir"\|"chop"` (bawaan `stir`) |
| GET/PUT | `/api/automation/settings` | Parameter otomatisasi |
| GET | `/api/logs?start&end&category&level&q&limit&offset` | Log aktivitas |
| GET | `/api/logs/export?...` | Ekspor CSV log |
| WS | `/ws` | Event real-time: `snapshot`, `reading`, `status`, `settings`, `log` |

---

## 6. Pengembangan

```bash
cd dashboard/backend && pip install -r requirements-dev.txt && python -m pytest   # tes aturan kontrol
cd dashboard/frontend && npm run build                                            # type-check + build
pio run                                                                            # compile firmware
```

Struktur backend:

```
app/
  main.py          # FastAPI app, WebSocket, menyajikan frontend hasil build
  controller.py    # state perangkat, kontrol aktuator, otomatisasi, log
  devices/         # DeviceLink: mock.py (simulator) & mqtt.py (ESP32 asli)
  routers/         # REST endpoints
  db.py            # SQLite
  assessment.py    # klasifikasi normal / warning / critical
```

> **Catatan keamanan:** dashboard tidak memakai login. Siapa pun di jaringan lokal yang sama bisa mengontrol aktuator. Jalankan hanya di jaringan yang tepercaya.
