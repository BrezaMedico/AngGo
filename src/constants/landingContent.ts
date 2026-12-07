export const LANDING_HERO = {
  headline: "Pantau angkot Jabodetabek secara live dari genggaman.",
  subheadline:
    "Lihat posisi armada di jalur nyata, garis penjemputan terdekat, hingga panduan naik dan pindah angkot otomatis dalam peta 2D dan 3D.",
  ctaLabel: "Buka Peta Angkot",
  previewRouteCode: "JAK.10",
  previewEta: "±3 mnt lagi",
  previewSummary: "213 koridor Jabodetabek terverifikasi (9 wilayah DKI, Bogor, Depok, Tangerang & Bekasi) · Pemerintah & Swasta",
} as const;

export const HOW_IT_WORKS_STEPS = [
  {
    step: "1",
    title: "Tentukan Titik Asal",
    description: "Nyalakan GPS perangkat, cari alamat di Jabodetabek, atau geser pin langsung di peta.",
  },
  {
    step: "2",
    title: "Pilih Opsi Rute & Tarif",
    description: "Lihat rute langsung atau transit maksimal 2 kali lengkap dengan kode warna, durasi, dan perkiraan tarif.",
  },
  {
    step: "3",
    title: "Dipandu Sampai Naik & Turun",
    description: "Pantau hitungan mundur angkot, deteksi naik otomatis, hingga pencarian angkot searah bila tertinggal.",
  },
] as const;

export const LANDING_FEATURES = [
  {
    title: "Pergerakan Mulus di Jalur Nyata",
    description: "Simulasi armada menyusuri koridor GTFS dan berputar halus di terminal, tampil sebagai sprite 2D atau model 3D low-poly.",
  },
  {
    title: "Busur Penjemputan & Arah Datang",
    description: "Busur melengkung memandu ke titik jemput terdekat jika jarak > 300 m, lengkap dengan perbandingan waktu jalan dan tiba.",
  },
  {
    title: "Deteksi Naik & Cari Ulang Searah",
    description: "Mengenali saat kamu naik atau tertinggal dan otomatis mencari angkot searah berikutnya.",
  },
] as const;

export const LANDING_CTA = {
  title: "Siap naik angkot tanpa menebak-nebak?",
  description: "Buka peta interaktif untuk memantau koridor Jabodetabek dan memulai sesi penjemputan.",
  buttonLabel: "Mulai Lacak di Peta",
} as const;
