# Arsitektur Teknis AngGo

## 1. Cakupan & Pemisahan Halaman
AngGo membatasi cakupan aplikasi pada tiga halaman App Router:
1. `/` ([page.tsx](file:///c:/Users/USER/AngGo/src/app/page.tsx)): Landing page dengan `Navbar`, 4 section (`Hero`, `Cara Kerja`, `Fitur`, `CTA`), dan `Footer`.
2. `/peta` ([peta/page.tsx](file:///c:/Users/USER/AngGo/src/app/peta/page.tsx)): Halaman pelacakan peta real-time, pemilihan lokasi awal/tujuan, rute jalan kaki, daftar angkot terdekat, panduan rute & transit, serta mode 3D third-person.
3. `404` ([not-found.tsx](file:///c:/Users/USER/AngGo/src/app/not-found.tsx)): Halaman fallback saat URL tidak ditemukan.

## 2. Alur Data Berlapis
```text
src/services/*Service.ts  (API fetch, Prisma/Neon, GTFS fallback, OSRM, Photon/Nominatim)
        │
        ▼
src/hooks/use*.ts          (State React, polling 3 detik, GPS watch, MapLibre lifecycle)
        │
        ▼
src/features/*/ & src/components/  (Komponen tampilan murni berbasis props)
```
- Komponen UI tidak pernah memanggil `fetch` atau Prisma langsung.
- Seluruh fungsi perhitungan jarak, snapping polyline, matching rute, ETA angkot, dan deteksi transit berada sebagai fungsi murni di `src/utils/`.
- Impor lintas fitur wajib melalui `src/features/<fitur>/index.ts`.

## 3. Data Geometri & Posisi Real-time
- Geometri rute berasal dari GTFS resmi Mikrotrans/JakLingko (`src/data/mock/jabodetabek-routes.json`) yang juga disinkronkan ke Neon PostgreSQL via `prisma/seed.ts`.
- Tanpa perangkat GPS aktif yang mengirim ke `POST /api/ingest/position`, posisi kendaraan digerakkan simulator deterministik sepanjang polyline rute nyata (`source: "SIMULATION"`).
- Bila `DATABASE_URL` belum dikonfigurasi, `transitRepoService.ts` memakai fallback data GTFS lokal agar demo tetap berjalan penuh.

