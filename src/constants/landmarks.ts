import type { GeocodeResult } from "@/types/transit";

export interface JabodetabekLandmark extends GeocodeResult {
  keywords: string[];
}

const makeLandmark = (
  id: string, label: string, subtitle: string, lat: number, lng: number, keywords: string[]
): JabodetabekLandmark => ({ id, label, subtitle, lat, lng, source: "landmark", keywords });

export const JABODETABEK_LANDMARKS: readonly JabodetabekLandmark[] = [
  makeLandmark("lm-tanah-abang", "Stasiun Tanah Abang", "Jakarta Pusat · Hub JAK.07, JAK.09, JAK.10, JAK.11", -6.1855, 106.8111, ["tanah abang", "stasiun"]),
  makeLandmark("lm-kota-tua", "Kota Tua / Stasiun Jakarta Kota", "Jakarta Barat · Tujuan JAK.10", -6.1369, 106.8133, ["kota tua", "jakarta kota", "kota"]),
  makeLandmark("lm-blok-m", "Terminal Blok M / Blok M Plaza", "Jakarta Selatan · Hub JAK.31, JAK.102", -6.2442, 106.8012, ["blok m", "m bloc", "kebayoran baru"]),
  makeLandmark("lm-lebak-bulus", "Terminal & MRT Lebak Bulus", "Jakarta Selatan · Hub JAK.95, JAK.102", -6.2891, 106.7712, ["lebak bulus", "mrt"]),
  makeLandmark("lm-grogol", "Terminal Grogol / Trisakti", "Jakarta Barat · Tujuan JAK.07", -6.1667, 106.7916, ["grogol", "trisakti", "roxy"]),
  makeLandmark("lm-karet", "Karet Tengsin / Sudirman", "Jakarta Pusat · Hub JAK.09, JAK.48A", -6.2056, 106.8105, ["karet", "sudirman", "benhil"]),
  makeLandmark("lm-tebet", "Stasiun Tebet", "Jakarta Selatan · Awal JAK.48A", -6.2255, 106.8581, ["tebet", "casablanca"]),
  makeLandmark("lm-kebayoran-lama", "Pasar Kebayoran Lama", "Jakarta Selatan · Tujuan JAK.11", -6.2358, 106.7829, ["kebayoran lama", "palmerah"]),
  makeLandmark("lm-pasar-minggu", "Terminal Pasar Minggu", "Jakarta Selatan · Tujuan JAK.95", -6.2831, 106.8437, ["pasar minggu", "pejaten"]),
  makeLandmark("lm-andara", "Andara / Pangkalan Jati (Cinere)", "Jakarta Selatan & Depok · Tujuan JAK.31", -6.3279, 106.8006, ["andara", "cinere", "depok"]),
  makeLandmark("lm-gondangdia", "Stasiun Gondangdia", "Jakarta Pusat · Hub JAK.10A", -6.1864, 106.8325, ["gondangdia", "menteng"]),
  makeLandmark("lm-cikini", "Stasiun Cikini / Salemba", "Jakarta Pusat · Tujuan JAK.10A", -6.1977, 106.8409, ["cikini", "salemba", "tim"]),
  makeLandmark("lm-pondok-indah", "Pondok Indah Mall (Jalan Kaki ke JAK.102)", "Jakarta Selatan · Jalan kaki ke koridor JAK.102", -6.2654, 106.7844, ["pondok indah", "pim"]),
  makeLandmark("lm-univ-pancasila", "Stasiun Universitas Pancasila (Depok)", "Perbatasan Depok · Hub JAK.44", -6.3389, 106.8342, ["univ pancasila", "depok", "lenteng agung"]),
  makeLandmark("lm-puri-beta", "CBD Ciledug / Puri Beta (Tangerang)", "Kota Tangerang · Hub JAK.107", -6.2306, 106.7238, ["puri beta", "ciledug", "tangerang"]),
  makeLandmark("lm-bintara", "Bintara / Stasiun Kranji (Bekasi Barat)", "Kota Bekasi · Hub JAK.85", -6.2196, 106.9524, ["bintara", "bekasi", "kranji"]),
  makeLandmark("lm-pondok-gede", "Pondok Gede Plaza", "Perbatasan Bekasi · Hub JAK.06", -6.2843, 106.9086, ["pondok gede", "bekasi", "kp rambutan"]),
  makeLandmark("lm-tanjung-priok", "Terminal Tanjung Priok", "Jakarta Utara · Hub JAK.01 & U02", -6.1096, 106.8834, ["tanjung priok", "plumpang", "utara"]),
  makeLandmark("lm-bogor-baranangsiang", "Terminal Baranangsiang / Botani", "Kota Bogor · Hub Angkot Hijau 01-23", -6.6012, 106.8058, ["bogor", "baranangsiang", "botani", "kebun raya"]),
  makeLandmark("lm-bogor-bubulak", "Terminal Bubulak / Laladon", "Kota & Kab. Bogor · Hub 02, 05, 07, 15", -6.5681, 106.7538, ["bubulak", "laladon", "dramaga", "bogor"]),
  makeLandmark("lm-cibinong", "Terminal Cibinong / Citeureup", "Kabupaten Bogor · Hub 37 & Trayek 44", -6.4847, 106.8548, ["cibinong", "citeureup", "kab bogor"]),
  makeLandmark("lm-depok", "Terminal Margonda / Stasiun Depok", "Kota Depok · Hub Mikro Trans D10A & 37", -6.3917, 106.8247, ["depok", "margonda", "jatijajar"]),
  makeLandmark("lm-tangerang-cimone", "Terminal Cimone / Cikokol", "Kota Tangerang · Hub B01, B02, A01A, A02", -6.1856, 106.6152, ["tangerang", "cimone", "cikokol"]),
  makeLandmark("lm-kab-tangerang-balaraja", "Terminal Balaraja / Citra Raya", "Kabupaten Tangerang · Hub A04, E03, E06, E10", -6.2008, 106.4535, ["balaraja", "citra raya", "tigaraksa", "kresek"]),
  makeLandmark("lm-tangsel-serpong", "Stasiun Serpong / Ciputat", "Kota Tangerang Selatan · Hub D16A, D20, C05, C09", -6.3199, 106.6657, ["tangsel", "serpong", "bsd", "ciputat"]),
  makeLandmark("lm-bekasi-kota", "Terminal Bekasi / Rawa Panjang", "Kota Bekasi · Hub K02A, K11A, K11B, K39", -6.2508, 107.0112, ["bekasi", "rawa panjang", "komsen", "rawalumbu"]),
  makeLandmark("lm-kab-bekasi-cikarang", "Cibitung / Cikarang Sentra", "Kabupaten Bekasi · Hub K43, K39, K17, K33", -6.2654, 107.1432, ["cikarang", "cibitung", "tambun", "kab bekasi"]),
];

export interface DemoPreset {
  id: string;
  label: string;
  origin: { lat: number; lng: number; label: string };
  destination: { lat: number; lng: number; label: string };
}

export const DEMO_PRESETS: readonly DemoPreset[] = [
  {
    id: "preset-direct",
    label: "Tanah Abang → Kota Tua",
    origin: { lat: -6.1855, lng: 106.8111, label: "Stasiun Tanah Abang" },
    destination: { lat: -6.1369, lng: 106.8133, label: "Kota Tua" },
  },
  {
    id: "preset-transfer",
    label: "Blok M → Pasar Minggu (Transit)",
    origin: { lat: -6.2442, lng: 106.8012, label: "Terminal Blok M" },
    destination: { lat: -6.2831, lng: 106.8437, label: "Terminal Pasar Minggu" },
  },
  {
    id: "preset-walk",
    label: "Pondok Indah → Andara (Jalan + Transit)",
    origin: { lat: -6.2654, lng: 106.7844, label: "Pondok Indah Mall" },
    destination: { lat: -6.3279, lng: 106.8006, label: "Andara Cinere" },
  },
];

export function searchLocalLandmarks(query: string): GeocodeResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return JABODETABEK_LANDMARKS.slice(0, 6);
  return JABODETABEK_LANDMARKS.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.subtitle.toLowerCase().includes(q) ||
      item.keywords.some((kw) => kw.includes(q))
  ).slice(0, 6);
}
