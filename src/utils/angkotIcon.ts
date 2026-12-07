import { PALETTE } from "@/constants/palette";
import type { RouteData } from "@/types/transit";

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [57, 91, 100];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function createFallbackSvg(fillHex: string, active: boolean): string {
  const trim = PALETTE.surface;
  const stroke = active ? PALETTE.ink : trim;
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 64 64">
      <rect x="17" y="6" width="30" height="52" rx="9" fill="${fillHex}" stroke="${stroke}" stroke-width="${active ? 3 : 2}"/>
      <path d="M21 13 Q32 9 43 13 L41 21 L23 21 Z" fill="${trim}"/>
      <rect x="22" y="24" width="20" height="24" rx="4" fill="${PALETTE.ink}" fill-opacity="0.75"/>
      <circle cx="22.5" cy="9.5" r="2" fill="${trim}"/>
      <circle cx="41.5" cy="9.5" r="2" fill="${trim}"/>
    </svg>
  `.trim();
}

export function loadSvgToImageData(svgMarkup: string, size = 96): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const img = new Image(size, size);
    const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const ctx = c.getContext("2d");
      if (!ctx) return reject(new Error("2D context unavailable"));
      ctx.drawImage(img, 0, 0, size, size);
      resolve(ctx.getImageData(0, 0, size, size));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("SVG sprite load failed"));
    };
    img.src = url;
  });
}

function loadPngElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed loading ${url}`));
    img.src = url;
  });
}

function tintBaseSprite(img: HTMLImageElement, targetHex: string, addHalo: boolean): ImageData {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");

  if (addHalo) {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(165, 201, 202, 0.38)";
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();
  }

  const maxH = size * 0.84;
  const scale = maxH / Math.max(1, img.height);
  const drawW = img.width * scale;
  const drawH = img.height * scale;
  ctx.shadowColor = "rgba(44, 51, 51, 0.42)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
  ctx.shadowColor = "transparent";

  const imageData = ctx.getImageData(0, 0, size, size);
  const d = imageData.data;
  const [tr, tg, tb] = hexToRgb(targetHex);

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i]!;
    const g = d[i + 1]!;
    const b = d[i + 2]!;
    const a = d[i + 3]!;
    if (a < 20) continue;
    const blueDominance = b - r;
    const isLightWindshield = r > 150 && g > 175 && b > 195;
    if (blueDominance > 26 && b > g + 4 && !isLightWindshield) {
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 145;
      const factor = Math.max(0.52, Math.min(1.32, lum));
      d[i] = Math.min(255, Math.round(tr * factor));
      d[i + 1] = Math.min(255, Math.round(tg * factor));
      d[i + 2] = Math.min(255, Math.round(tb * factor));
    }
  }
  return imageData;
}

export function getVehicleSpriteId(colorHex?: string): string {
  const safe = (colorHex || PALETTE.primary).replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
  return `anggo-angkot-${safe || "default"}`;
}

export async function createAngkotSpriteAtlas(
  routes: readonly RouteData[]
): Promise<Record<string, ImageData>> {
  const uniqueColors = new Map<string, string>();
  for (const r of routes) {
    const hex = r.color ?? PALETTE.primary;
    const key = getVehicleSpriteId(hex);
    if (!uniqueColors.has(key)) uniqueColors.set(key, hex);
  }

  const atlas: Record<string, ImageData> = {};
  try {
    const baseImg = await loadPngElement("/images/angkot-topdown.png");
    atlas["anggo-angkot"] = tintBaseSprite(baseImg, PALETTE.primary, false);
    atlas["anggo-angkot-active"] = tintBaseSprite(baseImg, PALETTE.ink, true);
    for (const [id, hex] of uniqueColors.entries()) {
      atlas[id] = tintBaseSprite(baseImg, hex, false);
    }
    return atlas;
  } catch {
    atlas["anggo-angkot"] = await loadSvgToImageData(createFallbackSvg(PALETTE.primary, false));
    atlas["anggo-angkot-active"] = await loadSvgToImageData(createFallbackSvg(PALETTE.ink, true));
    for (const [id, hex] of uniqueColors.entries()) {
      atlas[id] = await loadSvgToImageData(createFallbackSvg(hex, false));
    }
    return atlas;
  }
}
