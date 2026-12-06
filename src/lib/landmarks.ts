import type { GeocodeResult } from "./types";

export interface JabodetabekLandmark extends GeocodeResult {
  keywords: string[];
}

export const JABODETABEK_LANDMARKS: readonly JabodetabekLandmark[] = [
  {
    id: "lm-tanah-abang",
    label: "Stasiun Tanah Abang",
    subtitle: "Jakarta Pusat · Hub JAK.07, JAK.09, JAK.10, JAK.11",
    lat: -6.1855,
    lng: 106.8111,
    source: "landmark",
    keywords: ["tanah abang", "stasiun tanah abang", "pasar tanah abang"],
  },
  {
    id: "lm-kota-tua",
    label: "Kota Tua / Stasiun Jakarta Kota",
    subtitle: "Jakarta Barat · Tujuan JAK.10",
    lat: -6.1369,
    lng: 106.8133,
    source: "landmark",
    keywords: ["kota tua", "jakarta kota", "fatahillah", "kota"],
  },
  {
    id: "lm-blok-m",
    label: "Terminal Blok M / Blok M Plaza",
    subtitle: "Jakarta Selatan · Hub JAK.31, JAK.102",
    lat: -6.2442,
    lng: 106.8012,
    source: "landmark",
    keywords: ["blok m", "terminal blok m", "m bloc", "kebayoran baru"],
  },
  {
    id: "lm-lebak-bulus",
    label: "Terminal & MRT Lebak Bulus",
    subtitle: "Jakarta Selatan · Hub JAK.95, JAK.102",
    lat: -6.2891,
    lng: 106.7712,
    source: "landmark",
    keywords: ["lebak bulus", "mrt lebak bulus", "poins square"],
  },
  {
    id: "lm-grogol",
    label: "Terminal Grogol / Trisakti",
    subtitle: "Jakarta Barat · Tujuan JAK.07",
    lat: -6.1667,
    lng: 106.7916,
    source: "landmark",
    keywords: ["grogol", "trisakti", "untar", "citraland", "roxy"],
  },
  {
    id: "lm-karet",
    label: "Karet Tengsin / Sudirman",
    subtitle: "Jakarta Pusat · Hub JAK.09, JAK.48A",
    lat: -6.2056,
    lng: 106.8105,
    source: "landmark",
    keywords: ["karet", "karet tengsin", "sudirman", "benhil", "bendungan hilir"],
  },
  {
    id: "lm-tebet",
    label: "Stasiun Tebet",
    subtitle: "Jakarta Selatan · Awal JAK.48A",
    lat: -6.2255,
    lng: 106.8581,
    source: "landmark",
    keywords: ["tebet", "stasiun tebet", "casablanca"],
  },
  {
    id: "lm-kebayoran-lama",
    label: "Pasar Kebayoran Lama",
    subtitle: "Jakarta Selatan · Tujuan JAK.11",
    lat: -6.2358,
    lng: 106.7829,
    source: "landmark",
    keywords: ["kebayoran lama", "stasiun kebayoran", "palmerah"],
  },
  {
    id: "lm-pasar-minggu",
    label: "Terminal Pasar Minggu",
    subtitle: "Jakarta Selatan · Tujuan JAK.95",
    lat: -6.2831,
    lng: 106.8437,
    source: "landmark",
    keywords: ["pasar minggu", "stasiun pasar minggu", "pejaten"],
  },
  {
    id: "lm-andara",
    label: "Andara / Pangkalan Jati (Cinere)",
    subtitle: "Jakarta Selatan & Depok · Tujuan JAK.31",
    lat: -6.3279,
    lng: 106.8006,
    source: "landmark",
    keywords: ["andara", "cinere", "depok", "cilandak", "fatmawati"],
  },
  {
    id: "lm-gondangdia",
    label: "Stasiun Gondangdia",
    subtitle: "Jakarta Pusat · Hub JAK.10A",
    lat: -6.1864,
    lng: 106.8325,
    source: "landmark",
    keywords: ["gondangdia", "menteng", "tugu tani"],
  },
  {
    id: "lm-cikini",
    label: "Stasiun Cikini / Salemba",
    subtitle: "Jakarta Pusat · Tujuan JAK.10A",
    lat: -6.1977,
    lng: 106.8409,
    source: "landmark",
    keywords: ["cikini", "salemba", "tim", "taman ismail marzuki"],
  },
  {
    id: "lm-pondok-indah",
    label: "Pondok Indah Mall (Jalan Kaki ke JAK.102)",
    subtitle: "Jakarta Selatan · Jalan kaki ke koridor JAK.102",
    lat: -6.2654,
    lng: 106.7844,
    source: "landmark",
    keywords: ["pondok indah", "pim", "metro pondok indah"],
  },
  {
    id: "lm-monas-juanda",
    label: "Stasiun Juanda / Monas Utara",
    subtitle: "Jakarta Pusat · Jalur JAK.10",
    lat: -6.1668,
    lng: 106.8304,
    source: "landmark",
    keywords: ["juanda", "monas", "istiqlal", "pasar baru"],
  },
  {
    id: "lm-kemang",
    label: "Kemang Selatan / Fatmawati",
    subtitle: "Jakarta Selatan · Sekitar jalur JAK.31 & JAK.95",
    lat: -6.2782,
    lng: 106.8095,
    source: "landmark",
    keywords: ["kemang", "ampera", "fatmawati"],
  },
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
