# Motor: mode Cacah dan Aduk — desain singkat

## Tujuan
Motor yang sama dipakai untuk dua pekerjaan dengan pisau yang diganti secara fisik:
**Cacah** (kecepatan PWM 40) dan **Aduk** (kecepatan PWM 25). Arah putaran sama; yang
berbeda hanya kecepatan. Kecepatan keduanya bisa disetel dari dashboard tanpa upload firmware.

## Bukan tujuan
- Tidak ada putaran dua arah (LPWM tetap LOW).
- Sistem tidak mendeteksi pisau mana yang terpasang; pengguna yang memastikan.
- Tidak ada jadwal otomatis untuk Cacah.
- Tidak ada sensor RPM; "kecepatan" = nilai PWM 0–255.

## Pendekatan (dipilih: 2)
1. Kecepatan di firmware (`config.h`), perintah hanya membawa nama mode. Sederhana, tapi ubah
   kecepatan = upload firmware.
2. **Kecepatan di setelan dashboard, backend mengirim angka PWM di tiap perintah (dipilih pengguna).**
   Bisa disetel tanpa upload; firmware tetap membatasi nilai yang diterima.

## Perilaku
- **Setelan motor** (halaman Automation, disimpan di database seperti setelan lain):
  `stir_speed` default 25, `chop_speed` default 40, rentang 10–255. Perubahan tercatat di log.
  Berlaku untuk run berikutnya, bukan run yang sedang berjalan.
- **Manual** (mode motor `manual`): pengguna memilih **Chop** atau **Stir**, durasi, lalu ON.
  Dialog konfirmasi mengingatkan pisau yang harus terpasang. Aturan lama tetap: ON manual
  ditolak saat mode `auto`; motor yang sedang jalan harus OFF dulu sebelum ganti mode kerja.
- **Otomatis**: jadwal yang ada tetap, selalu memakai mode Aduk dengan `stir_speed`.
- **Status**: status motor membawa mode kerja run yang sedang jalan (`chop`/`stir`, kosong saat
  mati). Kartu di Overview dan Control menampilkan "Chopping"/"Stirring" + sisa waktu.
- **Log**: mis. `Motor ON for 60 s (manual, chop, speed 40)`.
- **API**: `POST /api/device/motor` menerima field opsional `profile: "chop" | "stir"`
  (default `stir`); ditolak (422) bila dikirim untuk pompa.
- **MQTT**: perintah motor ON membawa `"speed": <PWM>` dan `"profile": "chop"|"stir"`.
- **Firmware**: memakai `speed` dari perintah, dibatasi ke 1–255; bila tidak ada memakai
  `MOTOR_PWM_DUTY` (kompatibel dengan perintah lama). LCD baris 2: `Cacah 45s` / `Aduk 45s`.
- **Pengaman** yang ada tidak berubah (batas 600 s, OFF saat MQTT putus, OFF saat boot, dsb.).
- **Simulasi (mock)** menerima kecepatan yang sama supaya mode mock tetap jalan.

## Bahasa tampilan
Dashboard tetap berbahasa Inggris seperti sekarang ("Chop"/"Stir"); LCD memakai
"Cacah"/"Aduk" karena pengguna melihatnya langsung di alat. Nama "Stirring Motor" diganti "Motor".

## Diserahkan ke pembangun
Tata letak persis kontrol pilihan mode di halaman Control; teks bantuan; pembaruan tes backend
yang ada (`backend/tests/test_controller.py`) plus tes baru untuk profile/speed.
