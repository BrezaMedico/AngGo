import fs from "node:fs";
import path from "node:path";

/**
 * Skrip opsional pelengkap untuk mengambil relasi angkot Bodetabek dari OpenStreetMap Overpass API.
 * Hanya menyimpan trayek yang memiliki geometri way valid; tidak mengarang koordinat bila gagal.
 */
const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const JABODETABEK_BBOX = "-6.72,106.48,-6.05,107.22";
const OUT_FILE = path.resolve(process.cwd(), "src/data/mock/osm-bodetabek-supplementary.json");

const QUERY = `[out:json][timeout:25];
(
  relation["type"="route"]["route"="share_taxi"](${JABODETABEK_BBOX});
  relation["type"="route"]["route"="minibus"](${JABODETABEK_BBOX});
);
out geom;`;

async function fetchFromOverpass() {
  for (const url of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: "POST",
        body: `data=${encodeURIComponent(QUERY)}`,
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "AngGo-OSM-Importer/1.0",
        },
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) {
        console.warn(`[OSM] ${url} -> HTTP ${res.status}`);
        continue;
      }
      const text = await res.text();
      if (!text.trim().startsWith("{")) {
        console.warn(`[OSM] ${url} returned non-JSON payload`);
        continue;
      }
      return JSON.parse(text);
    } catch (err) {
      console.warn(`[OSM] ${url} error:`, err instanceof Error ? err.message : String(err));
    }
  }
  return null;
}

async function main() {
  const payload = await fetchFromOverpass();
  if (!payload || !Array.isArray(payload.elements)) {
    console.error("Overpass API tidak tersedia atau timeout. Tidak ada data OSM yang ditambahkan.");
    process.exit(1);
  }

  const fetchedAt = new Date().toISOString();
  const valid = [];
  const skipped = [];

  for (const rel of payload.elements) {
    if (rel.type !== "relation") continue;
    const tags = rel.tags ?? {};
    const code = (tags.ref || "").trim();
    if (!code) {
      skipped.push({ id: `osm-${rel.id}`, reason: "Tag ref/kode trayek kosong" });
      continue;
    }
    const ways = (rel.members ?? []).filter((m) => m.type === "way" && Array.isArray(m.geometry));
    const coords = ways.flatMap((w) => w.geometry.map((pt) => [pt.lon, pt.lat]));
    if (coords.length < 15) {
      skipped.push({ id: `osm-${rel.id} (${code})`, reason: "Geometri terlalu pendek/tidak lengkap" });
      continue;
    }
    valid.push({
      id: `OSM-${rel.id}`,
      code,
      name: tags.name || `${tags.from ?? "?"} - ${tags.to ?? "?"}`,
      openingHours: tags.opening_hours ?? null,
      source: "OpenStreetMap (Overpass API)",
      fetchedAt,
      license: "ODbL (© OpenStreetMap contributors)",
      polyline: coords,
    });
  }

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify({ fetchedAt, valid, skipped }, null, 2), "utf8");
  console.log(`Saved ${valid.length} valid OSM relations (${skipped.length} skipped) -> ${OUT_FILE}`);
}

main();

