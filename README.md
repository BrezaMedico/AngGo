# AngGo — Peta Interaktif & Pelacakan Angkot Jabodetabek

Website peta interaktif mobile-first untuk memantau pergerakan angkot Mikrotrans Jabodetabek, merencanakan rute hingga 2x transit, dan memandu sesi penjemputan secara penuh di mode **2D** (sprite tampak atas) dan **3D** (model low-poly Three.js).

## Cakupan Halaman (3 Halaman)

1. **`/`** (`src/app/page.tsx`): Landing page AngGo dengan logo resmi, pratinjau armada, dan CTA ke `/peta`.
2. **`/peta`** (`src/app/peta/page.tsx`): Peta interaktif Jabodetabek (MapLibre GL JS + Three.js instanced 3D), izin & penentuan titik asal 3 metode, perencanaan rute multi-transit, serta state machine penjemputan (S1–S4) lengkap dengan **Mode Uji**.
3. **`404`** (`src/app/not-found.tsx`): Halaman saat alamat tidak ditemukan dengan tautan ke `/` dan `/peta`.

## Teknologi Utama

- **Framework**: Next.js 16.5 (App Router), React 19, TypeScript strict, Tailwind CSS v4.
- **Peta & 3D**: MapLibre GL JS `6.21.0` + OpenFreeMap (`styles/liberty` yang diredam) + Three.js (`InstancedMesh` model angkot low-poly `<= 800` segitiga).
- **Data Rute Nyata Jabodetabek**: 426 rute arah (`213` koridor di 9 wilayah: DKI Jakarta, Kota/Kab. Bogor, Kota Depok, Kota/Kab. Tangerang, Tangerang Selatan, Kota/Kab. Bekasi) mencakup armada **Pemerintah** (Mikrotrans JakLingko, Mikro Trans Depok) dan **Swasta** (angkot reguler Bogor/KOASI/Tangerang/Tangsel), disimpan modular di `src/data/regions/` dan diimpor via `npm run data:jabodetabek` (`scripts/import-jabodetabek-all.mjs`) dari [GTFS resmi Transjakarta](https://gtfs.transjakarta.co.id/files/file_gtfs.zip), ArcGIS Geoportal Pemkab Bogor, GTFS Angkot Bogor, dan OpenStreetMap Overpass API. Rute terverifikasi tanpa geometri jalan terbuka dicatat transparan di `src/data/regions/pending-geometry.json`.
- **Database**: Neon PostgreSQL + Prisma 7 (`@prisma/adapter-pg`) dengan fallback modular ke `src/data/regions/` dan `src/data/mock/jabodetabek-routes.json`.

## Menjalankan Secara Lokal

1. Pasang dependensi: `npm install`
2. Impor & normalisasi ulang seluruh data koridor Jabodetabek (opsional): `npm run data:jabodetabek` (atau `npm run data:import` untuk GTFS dasar)
3. Salin env contoh jika memakai Neon PostgreSQL (opsional): `cp .env.example .env` lalu `npx prisma migrate deploy && npm run db:seed`
4. Jalankan server pengembangan: `npm run dev`
5. Buka `http://localhost:3000` (uji mekanik state machine langsung lewat menu **Uji** di `/peta`).

## Verifikasi Otomatis

```bash
npm run typecheck
npm run lint
npm test
npm run build
```
