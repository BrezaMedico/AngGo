import type { StyleSpecification } from "maplibre-gl";
import { MAP_COLORS } from "@/constants/palette";

const OPENFREEMAP_LIBERTY_URL = "https://tiles.openfreemap.org/styles/liberty";

export const FALLBACK_BLANK_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [
    {
      id: "anggo-background",
      type: "background",
      paint: { "background-color": MAP_COLORS.background },
    },
  ],
};

function shouldMuteOrRemoveLayer(layer: Record<string, unknown>): boolean {
  const id = typeof layer.id === "string" ? layer.id : "";
  const type = typeof layer.type === "string" ? layer.type : "";
  if (type === "raster") return true;
  // Remove minor alley/service/footway/poi clutter per Section B ("redam basemap: sembunyikan jalan kecil/gang dan labelnya")
  if (id.startsWith("poi_") || /_service|_track|_path|footway|steps|cycleway|minor|alley/.test(id)) {
    return true;
  }
  return false;
}

function recolorLayer(layer: Record<string, unknown>): Record<string, unknown> {
  const id = typeof layer.id === "string" ? layer.id : "";
  const type = typeof layer.type === "string" ? layer.type : "";
  const paint = layer.paint && typeof layer.paint === "object" ? { ...(layer.paint as Record<string, unknown>) } : {};
  const layout = layer.layout && typeof layer.layout === "object" ? { ...(layer.layout as Record<string, unknown>) } : undefined;

  if (type === "background") {
    paint["background-color"] = MAP_COLORS.background;
  } else if (type === "fill") {
    if ("fill-pattern" in paint) delete paint["fill-pattern"];
    if (id.includes("water")) paint["fill-color"] = MAP_COLORS.water;
    else if (id.includes("building")) {
      paint["fill-color"] = MAP_COLORS.building2d;
      paint["fill-outline-color"] = MAP_COLORS.roadCasing;
    } else if (/park|landuse|landcover|wood|grass|aeroway/.test(id)) paint["fill-color"] = MAP_COLORS.park;
    else paint["fill-color"] = MAP_COLORS.landSoft;
  } else if (type === "fill-extrusion") {
    paint["fill-extrusion-color"] = MAP_COLORS.building3d;
    paint["fill-extrusion-opacity"] = 0.45;
  } else if (type === "line") {
    if (/water|river|canal/.test(id)) paint["line-color"] = MAP_COLORS.water;
    else if (id.includes("boundary")) paint["line-color"] = MAP_COLORS.boundary;
    else if (id.includes("casing")) paint["line-color"] = MAP_COLORS.roadCasing;
    else if (/motorway|trunk|primary|secondary/.test(id)) paint["line-color"] = MAP_COLORS.roadMajor;
    else {
      paint["line-color"] = MAP_COLORS.roadMinor;
      paint["line-opacity"] = 0.55;
    }
  } else if (type === "symbol") {
    if (/road|street|highway/.test(id)) {
      if (layout) layout["text-size"] = 10;
      paint["text-opacity"] = 0.62;
    }
    if ("text-color" in paint) {
      paint["text-color"] = /water|road|street/.test(id) ? MAP_COLORS.textSubtle : MAP_COLORS.textMain;
      paint["text-halo-color"] = MAP_COLORS.background;
      paint["text-halo-width"] = 1.6;
    }
  }

  return { ...layer, paint, ...(layout ? { layout } : {}) };
}

export async function loadAngGoMapStyle(): Promise<{
  style: StyleSpecification;
  isOfflineFallback: boolean;
}> {
  try {
    const res = await fetch(OPENFREEMAP_LIBERTY_URL, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return { style: FALLBACK_BLANK_STYLE, isOfflineFallback: true };
    const raw = (await res.json()) as StyleSpecification & { layers?: Array<Record<string, unknown>> };
    const layers = Array.isArray(raw.layers)
      ? raw.layers.filter((l) => !shouldMuteOrRemoveLayer(l)).map(recolorLayer)
      : [];
    return {
      style: { ...raw, layers: layers as StyleSpecification["layers"] },
      isOfflineFallback: false,
    };
  } catch {
    return { style: FALLBACK_BLANK_STYLE, isOfflineFallback: true };
  }
}
