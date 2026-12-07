import type { JabodetabekRegion } from "@/types/transit";

export interface RegionMeta {
  slug: string;
  label: JabodetabekRegion;
  shortLabel: string;
  center: readonly [number, number]; // [lng, lat]
  zoom: number;
}

export const JABODETABEK_REGIONS: readonly RegionMeta[] = [
  { slug: "dki-jakarta", label: "DKI Jakarta", shortLabel: "Jakarta", center: [106.827, -6.2088], zoom: 12.2 },
  { slug: "kota-bogor", label: "Kota Bogor", shortLabel: "Kota Bogor", center: [106.797, -6.597], zoom: 12.8 },
  { slug: "kab-bogor", label: "Kabupaten Bogor", shortLabel: "Kab. Bogor", center: [106.75, -6.495], zoom: 11.7 },
  { slug: "kota-depok", label: "Kota Depok", shortLabel: "Depok", center: [106.83, -6.395], zoom: 12.6 },
  { slug: "kota-tangerang", label: "Kota Tangerang", shortLabel: "Kota Tng", center: [106.63, -6.178], zoom: 12.5 },
  { slug: "kab-tangerang", label: "Kabupaten Tangerang", shortLabel: "Kab. Tng", center: [106.51, -6.21], zoom: 11.7 },
  { slug: "kota-tangerang-selatan", label: "Kota Tangerang Selatan", shortLabel: "Tangsel", center: [106.705, -6.298], zoom: 12.5 },
  { slug: "kota-bekasi", label: "Kota Bekasi", shortLabel: "Kota Bks", center: [106.995, -6.245], zoom: 12.4 },
  { slug: "kab-bekasi", label: "Kabupaten Bekasi", shortLabel: "Kab. Bks", center: [107.12, -6.255], zoom: 12.0 },
] as const;

export const JABODETABEK_STRICT_BOUNDS = {
  minLat: -6.78,
  maxLat: -5.98,
  minLng: 106.34,
  maxLng: 107.22,
} as const;

export const EXCLUDED_EXTERNAL_TERMS = [
  "karawang",
  "cikampek",
  "cianjur",
  "cipanas",
  "sukabumi",
  "cicurug",
  "pelabuhanratu",
  "kota serang",
  "kabupaten serang",
  "merak",
  "cilegon",
  "rangkasbitung",
  "kabupaten lebak",
  "purwakarta",
  "bandung",
] as const;

export function getRegionMeta(regionOrSlug: string): RegionMeta | undefined {
  return JABODETABEK_REGIONS.find(
    (r) => r.slug === regionOrSlug || r.label === regionOrSlug
  );
}
