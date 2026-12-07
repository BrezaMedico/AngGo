# Aturan Proyek AngGo

## 1. Ringkasan Proyek

AngGo adalah website angkot digital dengan fitur pelacakan lokasi secara real-time untuk membantu pengguna mendapatkan informasi angkot dengan cepat, terutama melalui ponsel. Cakupan website dibatasi secara ketat pada tiga halaman saja: landing page (`/`) untuk memperkenalkan layanan dan mengarahkan pengguna ke peta, halaman peta (`/peta`) untuk melihat posisi angkot terdekat secara real-time beserta rute selanjutnya, dan halaman 404 untuk alamat yang tidak ditemukan. Pemilik proyek mengarahkan pengembangan melalui AI coding agent tanpa menulis kode sendiri, sehingga kejelasan struktur dan komunikasi menjadi prioritas. Agent dilarang menambah halaman, menu, atau fitur baru di luar tiga halaman tersebut tanpa persetujuan eksplisit dari pemilik.

## 2. Aturan Inisialisasi (Prompt Pertama)

- Baca seluruh isi `RULES.md` sebelum menulis kode atau membuat file apa pun.
- Ringkas pemahaman proyek dalam maksimal 5 kalimat, lalu minta konfirmasi pemilik sebelum mulai membangun.
- Usulkan satu pilihan stack beserta alasan singkat jika stack belum ditentukan, dan tunggu persetujuan pemilik sebelum membuat file.
- Buat kerangka folder sesuai Bagian 3 lebih dulu, lalu bangun fondasi desain (design tokens warna, tipografi, dan spasi) di `src/styles/`.
- Bangun MVP secara berurutan: layout (`Navbar`, `Footer`) → landing page (`/`) → halaman peta (`/peta`) → daftar angkot terdekat → info rute selanjutnya.
- Gunakan data dummy di `src/data/mock/` dengan label jelas dan struktur yang mudah diganti jika data real-time belum tersedia.
- Laporkan apa yang baru dibuat beserta langkah pengecekannya setiap kali satu tahapan selesai.

## 3. Struktur Folder Proyek

Stack aktif: **Next.js 16 (App Router) + TypeScript strict + Tailwind CSS v4 + Prisma 7 + Neon PostgreSQL**. Folder `src/app/` dipakai sesuai konvensi Next.js App Router untuk routing halaman dan API, sementara seluruh komponen, fitur, hook, service, util, konstanta, style, dan tipe mengikuti pemisahan peran berikut:

```text
AngGo/
├── RULES.md                   # file aturan ini
├── README.md                  # cara install, menjalankan, ringkasan struktur
├── .env.example               # daftar variabel env tanpa nilai rahasia
├── public/                    # aset statis publik, gambar logo/angkot & MapLibre worker
│   └── images/                # anggo-logo.png, angkot-topdown.png
├── docs/                      # dokumentasi teknis proyek
│   └── architecture.md        # keputusan teknis dan alur data
├── prisma/                    # skema Prisma, migrasi, dan seed Neon
├── scripts/                   # skrip impor GTFS/OSM dan salin worker peta
└── src/                       # seluruh kode sumber aplikasi
    ├── app/                   # Next.js App Router: 3 halaman (/, /peta, 404) + API routes
    ├── features/              # kode per fitur, tiap folder punya index sebagai satu pintu
    │   ├── landing/           # HeroSection, HowItWorksSection, FeaturesSection, CtaSection
    │   ├── map/               # MapView, AngkotCard, NearbyAngkotList, LastUpdatedBadge, MapPanelSheet, LocationSearchInput, MapWorkspace, MapWorkspaceOverlays, LocationIntroOverlay, PinPickerOverlay, OffscreenTrackerPill, RouteLegendDrawer, RegionFilterChips, PendingGeometrySection, TestModePanel
    │   └── route/             # NextRoutePanel, PickupSessionPanel, RouteLine, StopList
    ├── components/            # komponen pakai ulang lintas fitur
    │   ├── ui/                # Button, Card, Chip, Badge, Spinner, EmptyState, ErrorState, Wordmark, ToastRegion
    │   └── layout/            # Navbar, Footer, PageContainer
    ├── hooks/                 # useGeolocation, useAngkotLive, useNextRoute, useMapController, useMapLayers, usePickupSession, useMapPinPicker, useLocationSearch
    ├── services/              # angkotService, routeService, geocodeService, walkRouteService, transitRepoService, vehiclePositionService, prismaClient
    ├── data/                  # mock/ (legacy 16 koridor & seed) & regions/ (9 JSON wilayah Jabodetabek, manifest.json, pending-geometry.json)
    ├── styles/                # tokens.css, global.css
    ├── utils/                 # fleetSimulator, fleetCycleMath, vehicleVisibility, angkot3DLayer, angkot3DGeometry, pickupStateMachine, pickupHelpers, pickupReplan, routeMatcher, polylineSimplify, bezierArc, operatingHours, fareEstimator
    ├── constants/             # daftar rute halaman, palet, landmark, regions (9 wilayah Jabodetabek), konten landing, transitConfig
    └── types/                 # definisi tipe data bersama
```

- Tentukan lokasi file berdasarkan pohon folder di atas sebelum membuat file apa pun.
- Jangan membuat folder baru di luar pohon folder di atas tanpa persetujuan pemilik.
- Simpan komponen yang dipakai di 2 tempat atau lebih di `src/components/`, dan komponen khusus satu fitur di `src/features/<nama-fitur>/`.
- Impor modul lintas fitur hanya melalui file `index` fitur tujuan, bukan melalui path file internalnya.
- Jangan membuat file bernama `misc`, `helpers`, atau `common` yang mencampur fungsi tidak berkaitan.
- Gunakan penamaan `kebab-case` untuk folder, `PascalCase` untuk komponen, awalan `use` untuk hook, dan akhiran `Service` untuk service.
- Perbarui pohon folder di `RULES.md` dan `README.md` setiap kali struktur folder berubah.

## 4. Aturan Komponen & Ukuran File

- Terapkan aturan satu komponen, satu file, satu tanggung jawab.
- Batasi panjang file termasuk gaya yang menyertainya: komponen maksimal 150 baris, page maksimal 60 baris (hanya merakit section tanpa logika), hook/service/util maksimal 100 baris, dan batas keras 200 baris untuk file kode apa pun.
- Pecah file menjadi modul lebih kecil saat panjangnya mencapai 80% dari batas sebelum menambah kode baru.
- Pisahkan logika dari tampilan: tempatkan akses API di `src/services/`, state serta logika di `src/hooks/`, dan buat komponen hanya merender dari props.
- Larang komponen UI memanggil API atau endpoint jaringan secara langsung.
- Pindahkan konstanta besar, teks panjang, dan data dummy ke `src/constants/` atau `src/data/mock/`, bukan di dalam komponen.
- Ekstrak potongan kode yang berulang 3 kali menjadi komponen, hook, atau util baru.
- Definisikan tipe props secara eksplisit beserta nilai default untuk setiap prop opsional.
- Rancang komponen tampilan agar dapat dipakai ulang di halaman lain tanpa perlu mengubah kodenya.

## 5. Aturan Desain

| Peran | Hex | Penggunaan |
| :--- | :--- | :--- |
| Teks & Permukaan Gelap | `#2C3333` | Teks utama, heading, permukaan gelap |
| Aksi Utama | `#395B64` | Tombol utama, link, elemen aktif, marker, jalur rute |
| Aksen & Sekunder | `#A5C9CA` | Border, state hover, chip, highlight |
| Latar Utama | `#E7F6F2` | Latar halaman dan permukaan kartu |

- Simpan seluruh warna sebagai CSS variables atau design tokens di `src/styles/`, dan larang penulisan kode hex langsung di dalam komponen.
- Gunakan hanya warna dari tabel palet beserta tint/shade turunannya; untuk status (aktif, offline, error), kombinasikan ikon, teks, dan tint palet lebih dulu, lalu minta izin pemilik jika masih kurang jelas.
- Verifikasi rasio kontras minimal WCAG AA (`4.5:1` untuk teks normal) pada setiap kombinasi warna teks dan latar.
- Gunakan satu keluarga font sans-serif (`Plus Jakarta Sans`) dengan maksimal 3 ukuran heading, 1 ukuran body, dan maksimal 2 ketebalan font (`500` dan `700`).
- Terapkan skala spasi kelipatan 4 px atau 8 px dengan ruang kosong lapang dan satu aksi utama per layar.
- Gunakan radius sudut konsisten 8–16 px dan bayangan tipis tanpa gradien atau dekorasi yang tidak berfungsi.
- Pakai satu set ikon yang sama (`@phosphor-icons/react`) di seluruh website.
- Rancang layout mobile-first dengan area sentuh minimal 44×44 px pada setiap tombol dan kontrol interaktif.
- Susun landing page (`/`) maksimal 4 section (Hero, Cara Kerja, Fitur, CTA + Footer), satu tombol CTA utama menuju `/peta`, dan jarak vertikal antar section 64–96 px.
- Jadikan peta fokus utama layar pada `/peta`, dengan daftar angkot dan info rute berupa panel yang tidak menutupi peta sepenuhnya di layar ponsel.
- Sediakan state loading, kosong (tidak ada angkot terdekat), dan error (izin GPS ditolak atau koneksi putus), serta tampilkan keterangan "terakhir diperbarui" pada data live.
- Batasi durasi animasi maksimal 200–300 ms hanya untuk umpan balik interaksi, dan hormati pengaturan `prefers-reduced-motion`.

## 6. Aturan Kode

- Jangan menambah dependency baru tanpa konfirmasi pemilik terlebih dahulu.
- Jangan mengubah file di luar tugas yang diminta pemilik.
- Simpan seluruh API key dan rahasia di environment variable, catat nama variabelnya di `.env.example`, dan jangan pernah commit nilai aslinya.
- Gunakan **MapLibre GL JS** sebagai satu-satunya library peta pada proyek ini.

## 7. Aturan Komunikasi dengan Pemilik

- Gunakan Bahasa Indonesia sederhana dan jelaskan setiap istilah teknis dalam maksimal satu kalimat.
- Kerjakan perubahan dalam langkah kecil dan jangan menulis ulang seluruh proyek untuk satu perbaikan.
- Ajukan maksimal 3 pertanyaan sebelum keputusan besar, disertai satu rekomendasi default untuk tiap pertanyaan.
- Akhiri setiap tugas dengan ringkasan berisi apa yang berubah, daftar file yang terpengaruh, dan cara mengecek hasilnya.

## 8. Checklist Sebelum Menyatakan Selesai

- [ ] Seluruh file ditempatkan sesuai pohon folder dan aturan penamaan pada Bagian 3.
- [ ] Tidak ada file yang melebihi batas baris (page ≤ 60, hook/service/util ≤ 100, komponen ≤ 150, batas keras 200 baris).
- [ ] Logika dan akses API terpisah di `src/hooks/` dan `src/services/`, bukan di dalam komponen tampilan.
- [ ] Seluruh warna hanya berasal dari token palet di `src/styles/` tanpa kode hex langsung di komponen, dan kontras teks lolos WCAG AA (≥ 4.5:1).
- [ ] Tampilan rapi di lebar ponsel (mobile-first), area sentuh minimal 44×44 px, dan panel `/peta` tidak menutupi peta sepenuhnya.
- [ ] State loading, kosong (tidak ada angkot terdekat), error (GPS ditolak/koneksi putus), serta keterangan "terakhir diperbarui" sudah tersedia.
- [ ] Cakupan tetap hanya pada `/`, `/peta`, dan halaman 404 tanpa fitur tambahan di luar scope.
- [ ] Tidak ada API key atau rahasia yang tertulis di kode sumber, dan seluruh variabel env tercatat di `.env.example`.
- [ ] Ringkasan perubahan, daftar file yang terpengaruh, dan cara mengecek sudah disampaikan ke pemilik.

