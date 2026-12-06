# AngGo — Angkot Digital & Pelacakan Realtime Jabodetabek

Aplikasi web mobile-first untuk mencari rute angkot Jabodetabek (berbasis data geometri jalan nyata Mikrotrans/JakLingko), melacak posisi armada secara realtime, menampilkan rute jalan kaki menuju titik naik terdekat, mendeteksi transit 1 kali pindah angkot, dan menyajikan navigasi 3D third-person.

## Tabel Layanan & Teknologi Open-Source / Gratis

| Fungsi | Pilihan | Lisensi | Kuota Gratis (Terverifikasi) | Risiko | Alasan Pemilihan |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Framework & UI** | Next.js 16.5 (App Router), React 19, TypeScript strict, Tailwind CSS v4 | MIT | Tidak terbatas (self-hosted / open-source) | Perlu penyesuaian minor jika naik versi mayor | Type-safety ketat dari schema hingga API, SSR ringan, dan CSS token terstruktur |
| **Library Peta & 3D** | MapLibre GL JS `6.21.0` | BSD-3-Clause | Tidak terbatas di sisi klien (WebGL) | Membutuhkan browser/GPU yang mendukung WebGL | Mendukung pitch 55–65°, bearing dinamis, ekstrusi bangunan 3D, dan animasi sprite 60fps tanpa vendor lock-in |
| **Vector Tiles & Style 3D** | OpenFreeMap (`styles/liberty`) | Software: MIT · Data OSM: ODbL 1.0 | Tidak ada API key dan tidak ada batas keras view di dokumentasi publik (fair use) | Server publik berbasis donasi tanpa SLA komersial | Menyediakan tile vektor global termasuk layer `building-3d` siap pakai dan mudah diwarnai ulang sesuai palet AngGo |
| **Geocoding & Reverse Geocoding** | Indeks Lokal Jabodetabek + Photon (`photon.komoot.io`) + Nominatim (`nominatim.openstreetmap.org`) | Photon: Apache-2.0 · Nominatim: GPLv2+ · Data: ODbL 1.0 | Photon: fair use tanpa SLA · Nominatim: maks. 1 req/detik, dilarang autocomplete per ketikan | Server publik dapat melakukan throttling jika trafik melonjak | Autocomplete memakai indeks lokal + Photon dengan debounce/cache; reverse GPS memakai Nominatim dengan rate limiter 1 req/detik dan `User-Agent` khusus |
| **Routing Pejalan Kaki** | OSRM Public Demo (`router.project-osrm.org/route/v1/foot`) | BSD-2-Clause · Data: ODbL 1.0 | Non-komersial/demo maks. ±1 req/detik tanpa SLA | Tidak boleh dipakai untuk produksi trafik tinggi; berpotensi timeout | Menghasilkan geometri jalan kaki nyata saat jarak > 150 m; otomatis fallback ke garis lurus putus-putus berpenanda jika gagal/rate-limited |
| **Geometri Rute Angkot Nyata** | GTFS Statis Resmi Transjakarta & Mikrotrans (`gtfs.transjakarta.co.id/files/file_gtfs.zip`) | **Belum terverifikasi secara eksplisit** di dalam arsip GTFS | Unduhan statis gratis (diimpor sekali ke DB/JSON) | URL atau struktur file GTFS dapat berubah tanpa pemberitahuan | Berisi 98 rute Mikrotrans `JAK.*` dengan koordinat jalan sebenarnya (`shapes.txt`) dan daftar halte resmi (`stops.txt`) |
| **Posisi Realtime & Ingest GPS** | Simulator deterministik sepanjang polyline (`SIMULATION`) + endpoint `POST /api/ingest/position` | Internal proyek (MIT) | Tidak terbatas (stateless) | Simulator tidak mencerminkan kemacetan aktual di lapangan | Tidak tersedia feed GTFS-RT publik terbuka untuk seluruh angkot Jabodetabek; endpoint ingest terautentikasi siap menerima data GPS perangkat asli |
| **Database** | Neon Serverless PostgreSQL + Prisma 7 (`@prisma/adapter-pg`) | Neon: Layanan terkelola · Prisma: Apache-2.0 | 1 GB penyimpanan/proyek, 100 CU-hours/bulan, scale-to-zero setelah 5 menit idle, 5 GB egress/bulan | Cold start ~500 ms saat bangun dari scale-to-zero | Mendukung koneksi pooled (`DATABASE_URL`) untuk runtime serverless dan koneksi langsung (`DIRECT_URL`) untuk migrasi |
| **Hosting & Transport Realtime** | Vercel Hobby + HTTP Polling 3 detik + interpolasi `requestAnimationFrame` | Layanan terkelola (non-komersial) | 1 juta pemanggilan function/bulan, 100 GB transfer data, durasi maks. 300 detik | Tidak cocok untuk trafik komersial skala besar tanpa upgrade paket | Arsitektur stateless 100% kompatibel dengan serverless gratis tanpa server WebSocket persisten |

## Cakupan Rute Awal (9 Koridor / 18 Rute Berarah)

Karena `[DAFTAR_RUTE_AWAL]` tidak diisi, dipilih 9 koridor Mikrotrans (JakLingko) dengan geometri jalan dan titik transit terbaik dari GTFS Transjakarta:
1. `JAK.10`: Tanah Abang ↔ Kota
2. `JAK.07`: Tanah Abang ↔ Grogol via Tawakal
3. `JAK.09`: Tanah Abang ↔ Karet via Roxy
4. `JAK.11`: Tanah Abang ↔ Kebayoran Lama
5. `JAK.48A`: Stasiun Tebet ↔ Karet
6. `JAK.102`: Blok M ↔ Lebak Bulus
7. `JAK.31`: Blok M ↔ Andara
8. `JAK.95`: Terminal Lebak Bulus ↔ Terminal Pasar Minggu
9. `JAK.10A`: Gondangdia ↔ Cikini via Salemba

## Menjalankan Proyek Secara Lokal

1. **Instalasi dependensi**
   ```bash
   npm install
   ```
2. **Konfigurasi environment**
   Salin `.env.example` menjadi `.env` lalu isi `DATABASE_URL` (pooled Neon), `DIRECT_URL` (direct unpooled Neon), dan `INGEST_API_KEY`:
   ```bash
   cp .env.example .env
   ```
   *(Catatan: jika `DATABASE_URL` belum diisi, aplikasi tetap berjalan menggunakan fallback data rute GTFS lokal di `src/data/jabodetabek-routes.json` dan penyimpanan GPS sementara di memori.)*
3. **Generate Prisma Client, Migrasi & Seed ke Neon**
   ```bash
   npx prisma generate
   npx prisma migrate deploy
   npm run db:seed
   ```
4. **Impor ulang data GTFS terbaru (opsional)**
   ```bash
   npm run data:import
   ```
5. **Jalankan server pengembangan**
   ```bash
   npm run dev
   ```

## Endpoint Ingest GPS Perangkat Asli

Sistem menyediakan endpoint terpisah untuk menerima data GPS armada nyata (menggantikan posisi `SIMULATION` selama `< 5 menit` terakhir):

- **URL:** `POST /api/ingest/position`
- **Header:** `Authorization: Bearer <INGEST_API_KEY>`
- **Body JSON:**
  ```json
  {
    "vehicleId": "JAK.10-OUTBOUND-V1",
    "lat": -6.175392,
    "lng": 106.827153,
    "heading": 12.5,
    "speedMps": 6.4
  }
  ```

## Deploy ke Vercel + Neon

1. Buat proyek PostgreSQL di Neon, salin **Pooled connection string** ke `DATABASE_URL` dan **Direct connection string** ke `DIRECT_URL`.
2. Jalankan `npx prisma migrate deploy` dan `npm run db:seed` dari mesin lokal dengan `.env` mengarah ke Neon.
3. Hubungkan repositori ke Vercel, masukkan semua variabel dari `.env.example` pada Environment Variables Vercel, lalu deploy.

## Checklist Uji Manual

- [ ] **Izin GPS ditolak**: Tekan ikon GPS lalu tolak izin di browser → muncul pesan error jelas dan pengguna masih bisa mengetik titik awal manual.
- [ ] **Pencarian & Rute Langsung**: Pilih preset *Tanah Abang → Kota Tua* → rute `JAK.10` tampil di peta sesuai jalur jalan raya, ikon angkot bergerak mulus, dan kartu rute menampilkan jarak & ETA angkot terdekat yang belum melewati titik naik.
- [ ] **Rute Jalan Kaki (> 150 m)**: Pilih preset *Pondok Indah → Andara* → muncul garis putus-putus berwarna `#9E7676` dari titik awal menuju titik naik beserta jarak dan estimasi waktu jalan kaki.
- [ ] **Rute Transit & Notifikasi Mendekat**: Pilih preset *Blok M → Pasar Minggu (Transit)* → tampil langkah berurutan (`Naik angkot JAK.102 → turun di Terminal Lebak Bulus → lanjut angkot JAK.95`). Saat memasuki mode Navigasi 3D dan posisi berada ≤ 250 m dari titik transit, toast dan banner peringatan transit muncul.
- [ ] **Navigasi 3D Third-Person**: Tekan *Mulai Navigasi 3D* → kamera miring ±60° menghadap arah gerak kendaraan dengan bangunan 3D terlihat; menggeser peta memunculkan tombol *Ikuti 3D*.
- [ ] **Uji Responsif Mobile**: Buka DevTools di lebar 375–390 px → bottom sheet dapat ditarik/ditekan untuk memperluas/memperkecil, seluruh tombol minimal 44 px, tidak ada teks meluap atau terpotong.

## Asumsi & Keterbatasan

- **ASUMSI konfigurasi default**: Radius pencocokan titik transit default `300 m` (`TRANSFER_RADIUS_METERS`), ambang rute jalan kaki `150 m` (`WALK_THRESHOLD_METERS`), dan radius peringatan turun transit `250 m` (`TRANSIT_ALERT_RADIUS_METERS`).
- **Posisi kendaraan**: Tanpa perangkat GPS aktif yang mengirim ke `/api/ingest/position`, posisi kendaraan digerakkan oleh simulator deterministik (`SIMULATION`) di sepanjang jalur GTFS nyata dan tidak membaca kemacetan lalu lintas aktual.
- **Layanan publik eksternal**: OpenFreeMap, Photon, Nominatim, dan OSRM Demo dijalankan oleh komunitas tanpa SLA; gangguan jaringan eksternal akan memicu mode fallback (garis jalan kaki lurus bertanda estimasi, atau indeks lokasi lokal).
- **Integritas perangkat lunak**: Seperti halnya seluruh perangkat lunak, nol error dari `tsc`, ESLint, unit test, dan build tidak menjamin sistem sepenuhnya bebas dari bug pada semua perangkat atau kondisi lapangan.

