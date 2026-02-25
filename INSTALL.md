# Instalasi Dari Nol (Web GUI)

Panduan ini untuk install project dari kondisi kosong sampai bisa dipakai di browser.

## 1. Prasyarat

- OS: Windows 10/11 atau Linux (Ubuntu 20.04+ disarankan)
- Python: 3.10 atau 3.11
- Browser: Google Chrome atau Chromium (dibutuhkan untuk automation register/login)
- Koneksi internet untuk install dependency

## 2. Ambil Source Code

Jika sudah punya folder project ini, lewati langkah ini.

```bash
git clone https://github.com/zcuss/g2pi.git g2pi-main
cd g2pi-main
```

## 3. Buat Virtual Environment

### Windows (PowerShell)

```powershell
py -3 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
```

Jika `py` tidak ada, pakai:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
```

### Linux (bash)

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
```

## 4. Install Dependency Project

```bash
pip install -r requirements.txt
```

Catatan:
- `customtkinter`, `opencv-python`, dan `Pillow` ada di requirements untuk kompatibilitas GUI lama.
- Untuk Web GUI, server utama tetap dari `main.py`.

## 5. Konfigurasi Environment

Buat file `.env`:

### Windows

```powershell
Copy-Item .env.example .env
```

### Linux

```bash
cp .env.example .env
```

Edit `.env` minimal:

```env
ADMIN_KEY=ganti_dengan_key_anda_sendiri
# PORT=7860
```

Keterangan:
- `ADMIN_KEY` wajib. Dipakai untuk login Web GUI.
- `PORT` opsional. Default `7860`.

## 6. Menjalankan Aplikasi

```bash
python main.py
```

Jika sukses, server listen di:

```text
http://127.0.0.1:7860
```

Lalu:
1. Buka URL tersebut di browser.
2. Login dengan `ADMIN_KEY` dari `.env`.

## 7. Verifikasi Cepat

Saat server hidup:

- Web GUI: buka `http://127.0.0.1:7860`
- Health (butuh login session): `GET /admin/health`
- Model list (butuh API key header jika diset): `GET /v1/models`

## 8. Konfigurasi Storage (Opsional)

Default storage menggunakan SQLite otomatis:

- File default: `data/data.db`

Opsional override path SQLite:

```env
SQLITE_PATH=./data/custom.db
```

Opsional PostgreSQL:

```env
DATABASE_URL=postgresql://user:pass@host:5432/dbname
```

Jika pakai PostgreSQL, install juga dependency:

```bash
pip install asyncpg
```

## 9. Kebutuhan Browser Automation (Auto Register/Login)

Fitur auto register/login akun menjalankan browser otomatis via:
- `DrissionPage`
- `undetected-chromedriver`

Pastikan Chrome/Chromium terpasang di OS.

Jika binary browser tidak terdeteksi otomatis, set path manual di `.env`:

```env
BROWSER_PATH=/usr/bin/chromium
```

Alternatif env yang juga didukung:
- `CHROME_PATH`
- `CHROMIUM_PATH`

Di Linux, path browser umum yang dideteksi otomatis:
- `/usr/bin/chromium`
- `/usr/bin/chromium-browser`
- `/usr/bin/google-chrome`
- `/usr/bin/google-chrome-stable`

## 10. Troubleshooting

### `python` atau `py` tidak ditemukan
- Install Python dari python.org.
- Saat install di Windows, centang "Add Python to PATH".

### Gagal install dependency (wheel/build tools)
- Upgrade pip:
```bash
python -m pip install --upgrade pip setuptools wheel
```

### Login selalu 401 Unauthorized
- Pastikan `ADMIN_KEY` di `.env` benar.
- Restart server setelah ubah `.env`.

### Port `7860` sudah dipakai
- Ubah `.env`:
```env
PORT=8080
```
- Jalankan ulang server.

### Auto-register gagal di Linux server
- Pastikan Chrome/Chromium terpasang.
- Aktifkan headless dari Settings jika environment tanpa display.
