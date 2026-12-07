import { describe, expect, it } from "vitest";
import { MODEL_3D_CONFIG } from "@/constants/transitConfig";
import { createAngkotLowPolyGeometries } from "../angkot3DGeometry";

describe("3D low-poly angkot model", () => {
  it("stays within the 800-triangle budget and seats wheels flush at road surface z = 0", () => {
    const parts = createAngkotLowPolyGeometries();
    expect(parts.totalTriangles).toBeGreaterThan(100);
    expect(parts.totalTriangles).toBeLessThanOrEqual(MODEL_3D_CONFIG.MAX_TRIANGLES);

    let minZ = Infinity;
    for (const geom of [parts.bodyGeometry, parts.darkTrimGeometry, parts.glassLightsGeometry]) {
      const pos = geom.getAttribute("position");
      for (let i = 0; i < pos.count; i += 1) {
        minZ = Math.min(minZ, pos.getZ(i));
      }
      geom.dispose();
    }
    expect(minZ).toBeGreaterThanOrEqual(-0.001);
    expect(minZ).toBeLessThanOrEqual(0.01);
  });
});

