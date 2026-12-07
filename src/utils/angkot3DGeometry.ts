import * as THREE from "three";
import { MODEL_3D_CONFIG } from "@/constants/transitConfig";

export interface AngkotLowPolyGeometries {
  bodyGeometry: THREE.BufferGeometry;
  darkTrimGeometry: THREE.BufferGeometry;
  glassLightsGeometry: THREE.BufferGeometry;
  totalTriangles: number;
}

function mergeGeometries(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let totalVerts = 0;
  for (const g of nonIndexed) {
    totalVerts += g.getAttribute("position").count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const g of nonIndexed) {
    const pos = g.getAttribute("position");
    const norm = g.getAttribute("normal");
    positions.set(pos.array as Float32Array, offset * 3);
    if (norm) normals.set(norm.array as Float32Array, offset * 3);
    offset += pos.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.computeBoundingSphere();
  return merged;
}

function boxAt(w: number, l: number, h: number, x: number, y: number, zCenter: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, l, h);
  g.translate(x, y, zCenter);
  return g;
}

function wheelAt(x: number, y: number, radius = 0.27, width = 0.19): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(radius, radius, width, 10, 1);
  // Rotate so cylinder axis runs along local X (axle), bottom tangent sits at z = 0
  g.rotateZ(Math.PI / 2);
  g.translate(x, y, radius);
  return g;
}

/**
 * Membangun model low-poly angkot (<= 800 segitiga) yang proporsinya mengikuti gambar tampak atas:
 * - Panjang ~3.45 m, lebar ~1.68 m, asumsi tinggi ~1.84 m, roda menempel pada permukaan z = 0.
 * - Hadap depan searah -Y (Mercator Utara saat heading = 0 deg) agar langsung sejajar peta 3D.
 */
export function createAngkotLowPolyGeometries(): AngkotLowPolyGeometries {
  // Body parts tinted per-corridor via InstancedMesh.setColorAt
  const bodyParts: THREE.BufferGeometry[] = [
    boxAt(1.62, 3.42, 0.72, 0, 0, 0.64), // Main lower body hull
    boxAt(1.52, 0.92, 0.82, 0, -1.04, 1.38), // Front cab section & slanted brow
    boxAt(1.48, 0.34, 0.80, 0, 1.48, 1.36), // Rear top frame matching top-down sprite
    boxAt(1.42, 2.08, 0.10, 0, 0.24, 1.78), // Roof deck
    boxAt(0.42, 1.84, 0.32, -0.46, 0.26, 0.96), // Left passenger bench
    boxAt(0.42, 1.84, 0.32, 0.46, 0.26, 0.96), // Right passenger bench
  ];

  // Dark trim & wheels (road-flush at z = 0)
  const darkParts: THREE.BufferGeometry[] = [
    boxAt(1.56, 3.46, 0.16, 0, 0, 0.34), // Front/rear bumper & chassis skirt
    boxAt(0.56, 1.90, 0.06, 0, 0.26, 1.02), // Cabin floor walkway
    boxAt(0.20, 0.14, 0.12, -0.90, -1.02, 1.24), // Left mirror
    boxAt(0.20, 0.14, 0.12, 0.90, -1.02, 1.24), // Right mirror
    wheelAt(-0.74, -1.06), // Front-left wheel (zMin = 0)
    wheelAt(0.74, -1.06), // Front-right wheel (zMin = 0)
    wheelAt(-0.74, 1.04), // Rear-left wheel (zMin = 0)
    wheelAt(0.74, 1.04), // Rear-right wheel (zMin = 0)
  ];

  // Glass windshield, white side stripes & headlights/taillights
  const glassParts: THREE.BufferGeometry[] = [
    boxAt(1.36, 0.50, 0.56, 0, -1.32, 1.44), // Front windshield
    boxAt(1.36, 0.12, 0.48, 0, 1.66, 1.42), // Rear window
    boxAt(0.06, 2.65, 0.16, -0.82, 0.10, 0.94), // Left white side stripe
    boxAt(0.06, 2.65, 0.16, 0.82, 0.10, 0.94), // Right white side stripe
    boxAt(0.32, 0.10, 0.14, -0.54, -1.72, 0.62), // Front left headlight
    boxAt(0.32, 0.10, 0.14, 0.54, -1.72, 0.62), // Front right headlight
  ];

  const bodyGeometry = mergeGeometries(bodyParts);
  const darkTrimGeometry = mergeGeometries(darkParts);
  const glassLightsGeometry = mergeGeometries(glassParts);

  const triCount = (g: THREE.BufferGeometry) => Math.round(g.getAttribute("position").count / 3);
  const totalTriangles = triCount(bodyGeometry) + triCount(darkTrimGeometry) + triCount(glassLightsGeometry);

  if (totalTriangles > MODEL_3D_CONFIG.MAX_TRIANGLES) {
    throw new Error(`3D angkot triangle count ${totalTriangles} exceeds budget ${MODEL_3D_CONFIG.MAX_TRIANGLES}`);
  }

  return { bodyGeometry, darkTrimGeometry, glassLightsGeometry, totalTriangles };
}

