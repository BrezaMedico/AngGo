import type { StyleSpecification } from "maplibre-gl";

const OPENFREEMAP_LIBERTY_URL = "https://tiles.openfreemap.org/styles/liberty";

const PALETTE = {
  cream: "#FFF8EA",
  creamSoft: "rgba(158, 118, 118, 0.08)",
  water: "rgba(158, 118, 118, 0.28)",
  park: "rgba(158, 118, 118, 0.14)",
  building2d: "rgba(158, 118, 118, 0.26)",
  building3d: "#9E7676",
  roadMinor: "rgba(158, 118, 118, 0.42)",
  roadMajor: "#FFF8EA",
  roadCasing: "rgba(129, 91, 91, 0.58)",
  boundary: "rgba(129, 91, 91, 0.35)",
  textMain: "#594545",
  textSubtle: "#815B5B",
} as const;

export const FALLBACK_BLANK_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [
    {
      id: "anggo-background",
      type: "background",
      paint: { "background-color": PALETTE.cream },
    },
  ],
};

function recolorLayer(layer: Record<string, unknown>): Record<string, unknown> {
  const id = typeof layer.id === "string" ? layer.id : "";
  const type = typeof layer.type === "string" ? layer.type : "";
  const paint =
    layer.paint && typeof layer.paint === "object"
      ? { ...(layer.paint as Record<string, unknown>) }
      : {};
  const layout =
    layer.layout && typeof layer.layout === "object"
      ? { ...(layer.layout as Record<string, unknown>) }
      : undefined;

  if (type === "background") {
    paint["background-color"] = PALETTE.cream;
  } else if (type === "fill") {
    if ("fill-pattern" in paint) {
      delete paint["fill-pattern"];
    }
    if (id.includes("water")) {
      paint["fill-color"] = PALETTE.water;
    } else if (id.includes("building")) {
      paint["fill-color"] = PALETTE.building2d;
      paint["fill-outline-color"] = "rgba(129, 91, 91, 0.36)";
    } else if (
      id.includes("park") ||
      id.includes("landuse") ||
      id.includes("landcover") ||
      id.includes("wood") ||
      id.includes("grass")
    ) {
      paint["fill-color"] = PALETTE.park;
    } else if (id.includes("aeroway")) {
      paint["fill-color"] = "rgba(158, 118, 118, 0.18)";
    } else {
      paint["fill-color"] = PALETTE.creamSoft;
    }
  } else if (type === "fill-extrusion") {
    paint["fill-extrusion-color"] = PALETTE.building3d;
    paint["fill-extrusion-opacity"] = 0.58;
  } else if (type === "line") {
    if (id.includes("water") || id.includes("river") || id.includes("canal")) {
      paint["line-color"] = PALETTE.water;
    } else if (id.includes("boundary")) {
      paint["line-color"] = PALETTE.boundary;
    } else if (id.includes("casing")) {
      paint["line-color"] = PALETTE.roadCasing;
    } else if (
      id.includes("motorway") ||
      id.includes("trunk") ||
      id.includes("primary") ||
      id.includes("secondary")
    ) {
      paint["line-color"] = PALETTE.roadMajor;
    } else if (id.includes("highway") || id.includes("road") || id.includes("street") || id.includes("path")) {
      paint["line-color"] = PALETTE.roadMinor;
    } else {
      paint["line-color"] = "rgba(158, 118, 118, 0.25)";
    }
  } else if (type === "symbol") {
    if ("text-color" in paint) {
      paint["text-color"] =
        id.includes("water") || id.includes("poi")
          ? PALETTE.textSubtle
          : PALETTE.textMain;
      paint["text-halo-color"] = PALETTE.cream;
      paint["text-halo-width"] = 1.6;
    }
    if (layout && id.startsWith("poi_")) {
      delete layout["icon-image"];
      delete layout["icon-size"];
      layout["text-anchor"] = "center";
      layout["text-offset"] = [0, 0];
    }
  }

  return {
    ...layer,
    paint,
    ...(layout ? { layout } : {}),
  };
}

export async function loadAngGoMapStyle(): Promise<{
  style: StyleSpecification;
  isOfflineFallback: boolean;
}> {
  try {
    const res = await fetch(OPENFREEMAP_LIBERTY_URL, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      return { style: FALLBACK_BLANK_STYLE, isOfflineFallback: true };
    }
    const raw = (await res.json()) as StyleSpecification & {
      layers?: Array<Record<string, unknown>>;
    };
    const recoloredLayers = Array.isArray(raw.layers)
      ? raw.layers
          .filter(
            (layer) =>
              layer.type !== "raster" &&
              layer.id !== "poi_r1" &&
              layer.id !== "poi_r7"
          )
          .map((layer) => recolorLayer(layer))
      : [];

    return {
      style: {
        ...raw,
        layers: recoloredLayers as StyleSpecification["layers"],
      },
      isOfflineFallback: false,
    };
  } catch {
    return { style: FALLBACK_BLANK_STYLE, isOfflineFallback: true };
  }
}
