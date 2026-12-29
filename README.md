# JurnalTrade

Aplikasi web jurnaling trading ringan berbasis **HTML + CSS + JavaScript murni (ES Modules)** — tanpa build step, tanpa framework, dan siap langsung di-deploy ke **Vercel** atau **GitHub Pages**.

## Fitur Utama

- **Ringkasan Performa** — KPI (P&L Bersih, Win Rate, Profit Factor, Max Drawdown, Expectancy, Avg R:R), kurva ekuitas interaktif (Canvas), insight disiplin otomatis, serta breakdown per strategi, psikologi, dan hari.
- **Jurnal Trade** — Pencarian, filter pasar/arah/hasil/strategi, pengurutan, tampilan tabel (desktop) dan kartu (HP), duplikat/edit/hapus, serta upload screenshot chart.
- **Kalender P&L** — Tampilan bulanan dengan warna hari profit/rugi dan panel detail per tanggal.
- **Kalkulator Risiko** — Hitung ukuran posisi ideal (Kripto, Saham IDX, Saham US, Forex termasuk pasangan JPY, dan Komoditas) plus satu klik kirim ke form jurnal.
- **Pengaturan & Backup** — Kustomisasi akun, mata uang (USD/IDR), batas rugi harian, daftar strategi, tema **Dark / Light Mode**, serta Import/Export **CSV** dan **JSON**.
- **Penyimpanan Aman & Sinkron Cloud (Supabase)** — Data lokal disimpan di `localStorage` + **IndexedDB** (untuk screenshot). Login di tab **Setelan → Sinkronisasi Cloud** agar trade, pengaturan, dan screenshot otomatis tersinkron antara laptop & HP melalui **Supabase** (Postgres + Auth + Storage privat dengan Row Level Security).
- **Reset ke 0** — Tersedia tombol **Reset ke 0** untuk mengosongkan trade, modal awal, batas risiko, dan nilai kalkulator menjadi `0` tanpa menghapus nama akun & daftar strategi.

## Struktur Proyek

```text
jurnal-trade-app/
├── index.html          # Halaman utama & struktur modal
├── manifest.json       # Web App Manifest (bisa dipasang di layar utama HP)
├── vercel.json         # Konfigurasi static hosting Vercel
├── .nojekyll           # Menonaktifkan Jekyll di GitHub Pages
├── assets/
│   └── favicon.svg     # Ikon aplikasi
├── css/
│   ├── tokens.css      # Variabel warna tema Dark & Light
│   ├── base.css        # Reset, tipografi, grid responsif
│   ├── components.css  # Komponen UI (tombol, kartu, input, modal, toast)
│   └── views.css       # Gaya spesifik per halaman
└── js/
    ├── main.js         # Entry point & event listeners
    ├── constants.js    # Konstanta & nilai default
    ├── utils.js        # Formatter uang/harga/tanggal & sanitizer URL
    ├── math.js         # Rumus P&L, R:R, win rate, drawdown, statistik
    ├── storage.js      # localStorage + IndexedDB + tema
    ├── sampleData.js   # Data simulasi contoh
    ├── state.js        # State aplikasi terpusat
    ├── io.js           # Import/Export CSV & JSON
    └── ui/             # Renderer per tab & modal
```

## Menjalankan Secara Lokal

Karena memakai **ES Modules** (`<script type="module">`), buka proyek melalui local server (jangan double-click langsung `index.html`):

- **VS Code**: Klik kanan `index.html` → **Open with Live Server**.
- **Node.js**: Jalankan `npx --yes serve .` di folder proyek, lalu buka URL yang tampil di terminal.

## Deploy ke GitHub Pages

1. Push folder ini ke repository GitHub kamu.
2. Buka **Settings → Pages** di repository tersebut.
3. Pada **Source**, pilih **Deploy from a branch** → branch `main` → folder `/ (root)`.
4. Simpan, tunggu beberapa saat, website langsung online (semua path sudah relatif `./`).

## Deploy ke Vercel

1. Push repository ke GitHub, atau install Vercel CLI (`npm i -g vercel`).
2. Di dashboard Vercel, klik **Add New → Project**, pilih repository ini.
3. Tidak perlu mengubah build command atau output directory (**Framework Preset: Other**).
4. Klik **Deploy**.

## Catatan

- Semua data tersimpan lokal di browser masing-masing pengguna (tidak dikirim ke server mana pun). Gunakan fitur **Backup JSON** secara berkala agar data aman jika browser dibersihkan atau pindah perangkat.
- File lama `jurnal_trading.html` masih dibiarkan sebagai cadangan; aman untuk dihapus setelah kamu cek semuanya berjalan sesuai keinginan.
