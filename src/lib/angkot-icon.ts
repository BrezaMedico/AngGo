function createAngkotSvg(isActive: boolean): string {
  const body = isActive ? "#594545" : "#815B5B";
  const roof = isActive ? "#815B5B" : "#9E7676";
  const trim = "#FFF8EA";

  // Top-down directional angkot sprite pointing UP (north = 0 deg bearing)
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
      <defs>
        <filter id="s" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#594545" flood-opacity="0.38"/>
        </filter>
      </defs>
      <g filter="url(#s)">
        <!-- Heading direction indicator -->
        <path d="M32 4 L39 14 L25 14 Z" fill="${trim}" stroke="${body}" stroke-width="2"/>
        <!-- Vehicle chassis -->
        <rect x="18" y="13" width="28" height="42" rx="8" fill="${body}" stroke="${trim}" stroke-width="2.5"/>
        <!-- Front windshield -->
        <path d="M22 18 Q32 15 42 18 L41 25 L23 25 Z" fill="${trim}"/>
        <!-- Roof panel -->
        <rect x="22" y="27" width="20" height="19" rx="4" fill="${roof}"/>
        <!-- Roof stripe -->
        <rect x="26" y="30" width="12" height="4" rx="2" fill="${trim}"/>
        <!-- Rear window -->
        <rect x="23" y="48" width="18" height="3.5" rx="1.5" fill="${trim}" fill-opacity="0.85"/>
        <!-- Headlights -->
        <circle cx="22.5" cy="15.5" r="1.8" fill="${trim}"/>
        <circle cx="41.5" cy="15.5" r="1.8" fill="${trim}"/>
      </g>
    </svg>
  `.trim();
}

export function loadSvgToImageData(
  svgMarkup: string,
  size = 64
): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const img = new Image(size, size);
    const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);

    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas 2D context unavailable"));
        return;
      }
      ctx.drawImage(img, 0, 0, size, size);
      resolve(ctx.getImageData(0, 0, size, size));
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to rasterize angkot sprite"));
    };

    img.src = url;
  });
}

export async function createAngkotSprites(): Promise<{
  normal: ImageData;
  active: ImageData;
}> {
  const [normal, active] = await Promise.all([
    loadSvgToImageData(createAngkotSvg(false)),
    loadSvgToImageData(createAngkotSvg(true)),
  ]);
  return { normal, active };
}

