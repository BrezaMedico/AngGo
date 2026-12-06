import fs from "node:fs";
import path from "node:path";

const src = path.resolve(
  process.cwd(),
  "node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs"
);
const destDir = path.resolve(process.cwd(), "public");
const dest = path.join(destDir, "maplibre-gl-worker.mjs");

if (!fs.existsSync(src)) {
  console.warn("maplibre-gl-worker.mjs not found; skipping worker copy.");
  process.exit(0);
}

fs.mkdirSync(destDir, { recursive: true });
fs.copyFileSync(src, dest);
console.log("Copied MapLibre worker -> public/maplibre-gl-worker.mjs");

