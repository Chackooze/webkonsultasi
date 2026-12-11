# Peer Polimedia — Website Konsultasi Dosen

Website statis (HTML, CSS, JavaScript) di Netlify. Tampilan krem dengan aksen burgundy, judul serif (Fraunces) dan motif bunga peony, mengikuti Vision Prototype tugas DIP.
Pengajuan konsultasi dikirim ke **email dosen** lewat otomasi **n8n**.

## Struktur
- `index.html`, `style.css`, `script.js` — halaman, kartu dosen, formulir (dropdown dosen), panel "Pengajuan terkirim" berisi ID dan status, serta chatbot
- `netlify/functions/submit-consultation.js` — validasi data lalu meneruskannya ke webhook n8n (Skenario 01)
- `netlify/functions/gemini-chat.js` — chatbot: lewat webhook n8n (Skenario 03), atau langsung ke Gemini sebagai cadangan
- `otomasi/` — workflow n8n yang tinggal di-import
- `otomasi/template-sheet-pengajuan.csv` — header untuk Google Sheets (dipakai Skenario 01 dan 02)

## Daftar dosen (dropdown)
Ibu Ica, Ibu Jessica, Ibu Micelle, Ibu Livi, Ibu Huang, Ibu Lia.
Email tiap dosen diatur di node **Validasi & Siapkan Email** (workflow 01) dan **Susun Rekap & Pengingat** (workflow 02).
Nama di dropdown harus sama persis dengan nama di daftar `DOSEN`.

## Skenario otomasi

| No | File | Trigger | Isi |
|----|------|---------|-----|
| 01 | `01-webhook-pengajuan-email-dosen.json` | Webhook | Tombol "Kirim pengajuan" → email ke dosen (bisa langsung di-reply ke mahasiswa) + email konfirmasi ke mahasiswa + Discord + simpan ke Sheets |
| 02 | `02-schedule-rekap-senin.json` | Schedule | Setiap Senin 08:00 WIB → rekap jadwal 7 hari ke depan ke email tiap dosen, pengingat ke tiap mahasiswa, ringkasan ke Discord |
| 03 | `03-webhook-chatbot-gemini.json` | Webhook | Chat masuk → Gemini model utama; jika gagal, pindah ke model cadangan → balasan ke website |
| 04 | `04-manual-uji-prompt-gemini.json` | Manual | Menguji prompt dan urutan fallback model (misalnya Gemini 3.5) sebelum dipublikasikan |

## Cara import ke n8n
1. Di n8n: **Workflows → (⋯) Import from File**, lalu pilih file JSON di folder `otomasi/`. Ulangi untuk keempat file.
2. Buat kredensial:
   - **SMTP** (untuk node Send Email). Untuk Gmail: host `smtp.gmail.com`, port `465`, SSL aktif, user = alamat Gmail, password = **App Password** Gmail.
   - **Header Auth** untuk Gemini: Name `x-goog-api-key`, Value = API key dari Google AI Studio.
   - **Google Sheets OAuth2** (untuk workflow 01 dan 02).
3. Buka tiap node yang bertanda merah lalu pilih kredensial yang sesuai.
4. Di node Code bagian **KONFIGURASI**, ganti:
   - email tiap dosen (`ganti-email-dosen.ac.id`)
   - `PENGIRIM` (harus sama dengan akun SMTP)
   - `DISCORD_WEBHOOK_URL` (atau `''` jika tidak memakai Discord)
5. Google Sheets: buat spreadsheet dengan tab **Pengajuan**, isi baris pertama dengan header dari `template-sheet-pengajuan.csv`, lalu tempel URL spreadsheet di node **Simpan ke Google Sheets** dan **Ambil Data Pengajuan**.
6. **Aktifkan** workflow 01, 02, dan 03. Workflow 04 cukup dijalankan manual dengan tombol *Execute workflow*.

## Environment variable di Netlify
Buka Site configuration → Environment variables:
- `N8N_WEBHOOK_URL` = Production URL webhook workflow 01 (contoh `https://n8n-kamu.com/webhook/konsultasi-mahasiswa`)
- `N8N_CHAT_WEBHOOK_URL` = Production URL webhook workflow 03 (contoh `https://n8n-kamu.com/webhook/chat-asisten`)
- `GEMINI_API_KEY` (opsional) — cadangan jika `N8N_CHAT_WEBHOOK_URL` tidak diisi

Setelah itu lakukan **Redeploy**.

> n8n harus bisa diakses dari internet (n8n Cloud, VPS, atau tunnel seperti `n8n start --tunnel`/ngrok). Jika n8n masih di `localhost`, Netlify tidak bisa menjangkaunya.

## Uji cepat
- Skenario 01: isi formulir → cek inbox dosen dan inbox mahasiswa. Website menampilkan ID pengajuan (`KNS-...`).
- Skenario 02: buka workflow 02, klik *Execute workflow* untuk mengirim rekap tanpa menunggu hari Senin.
- Skenario 03: buka chatbot "Tanya Asisten" di website.
- Skenario 04: jalankan manual, lalu lihat hasilnya di node **Ringkas Hasil Uji** (mode Table). Baris "➡️ RINGKASAN" menunjukkan model mana yang akhirnya menjawab.

## Batasan
- Belum ada login. Siapa pun yang tahu URL website bisa mengirim formulir, jadi tambahkan CAPTCHA/rate limit sebelum dipakai publik.
- Status pengajuan di Sheets diubah manual oleh dosen/admin. Isi `dibatalkan` atau `ditolak` agar tidak ikut rekap Senin.
- Kredensial (SMTP, API key, webhook Discord) disimpan di n8n/Netlify, tidak pernah di browser.
