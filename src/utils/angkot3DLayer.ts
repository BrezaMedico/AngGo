import { type CustomLayerInterface, type CustomRenderMethodInput, type Map as MapLibreMap, MercatorCoordinate } from "maplibre-gl";
import * as THREE from "three";
import { toRad } from "./geoDistance";
import { createAngkotLowPolyGeometries } from "./angkot3DGeometry";
import type { VisibleVehicleItem } from "./vehicleVisibility";

const MAX_INSTANCES = 128;

export interface Angkot3DLayerHandle {
  layer: CustomLayerInterface;
  updateVehicles: (items: readonly VisibleVehicleItem[], enabled: boolean) => void;
}

export function createAngkot3DLayer(): Angkot3DLayerHandle {
  let latestItems: readonly VisibleVehicleItem[] = [];
  let isEnabled = false;
  let renderer: THREE.WebGLRenderer | null = null;
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const rootGroup = new THREE.Group();

  const { bodyGeometry, darkTrimGeometry, glassLightsGeometry } = createAngkotLowPolyGeometries();
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x2c3333, side: THREE.DoubleSide });
  const glassMat = new THREE.MeshLambertMaterial({ color: 0xdbeafe, side: THREE.DoubleSide });

  const bodyMesh = new THREE.InstancedMesh(bodyGeometry, bodyMat, MAX_INSTANCES);
  const darkMesh = new THREE.InstancedMesh(darkTrimGeometry, darkMat, MAX_INSTANCES);
  const glassMesh = new THREE.InstancedMesh(glassLightsGeometry, glassMat, MAX_INSTANCES);

  for (const m of [bodyMesh, darkMesh, glassMesh]) {
    m.frustumCulled = false;
    m.count = 0;
    rootGroup.add(m);
  }
  scene.add(rootGroup);

  const ambient = new THREE.AmbientLight(0xffffff, 0.82);
  const sun = new THREE.DirectionalLight(0xffffff, 0.85);
  sun.position.set(0.45, -0.55, 0.9);
  scene.add(ambient, sun);

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color(0x395b64);
  bodyMesh.setColorAt(0, colorTmp);
  const mapRef: { current: MapLibreMap | null } = { current: null };

  const layer: CustomLayerInterface = {
    id: "anggo-angkot-3d",
    type: "custom",
    renderingMode: "3d",

    onAdd(map: MapLibreMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
      mapRef.current = map;
      renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false;
    },

    render(_gl: WebGLRenderingContext | WebGL2RenderingContext, options: CustomRenderMethodInput) {
      if (!isEnabled || latestItems.length === 0 || !renderer || !mapRef.current) return;

      const zoom = mapRef.current.getZoom();
      // Cartographic scale so low-poly 3D angkot remains legible like navigation apps while wheel base stays z = 0
      const zoomScaleFactor = Math.max(2.8, Math.min(14.0, Math.pow(2, 16.4 - zoom) * 3.8 + 2.2));
      const refCoord = MercatorCoordinate.fromLngLat(mapRef.current.getCenter(), 0);
      const meterScale = refCoord.meterInMercatorCoordinateUnits();
      const count = Math.min(MAX_INSTANCES, latestItems.length);

      for (let i = 0; i < count; i += 1) {
        const item = latestItems[i]!;
        const v = item.vehicle;
        const mc = MercatorCoordinate.fromLngLat([v.lng, v.lat], 0);
        // Position relative to camera center in meters so Float32 precision remains jitter-free
        const dxMeters = (mc.x - refCoord.x) / meterScale;
        const dyMeters = (mc.y - refCoord.y) / meterScale;

        dummy.position.set(dxMeters, dyMeters, 0);
        dummy.rotation.set(0, 0, toRad(v.heading));
        const s = zoomScaleFactor * (item.isTracked ? 1.18 : 1.0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();

        bodyMesh.setMatrixAt(i, dummy.matrix);
        darkMesh.setMatrixAt(i, dummy.matrix);
        glassMesh.setMatrixAt(i, dummy.matrix);
        colorTmp.set(v.corridorColor ?? "#395B64");
        bodyMesh.setColorAt(i, colorTmp);
      }

      bodyMesh.count = count;
      darkMesh.count = count;
      glassMesh.count = count;
      bodyMesh.instanceMatrix.needsUpdate = true;
      darkMesh.instanceMatrix.needsUpdate = true;
      glassMesh.instanceMatrix.needsUpdate = true;
      if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;

      // Fold Mercator world translation + meter scale into Float64 projectionMatrix so Three.js normalMatrix stays unit scale
      const worldFromMeters = new THREE.Matrix4()
        .makeTranslation(refCoord.x, refCoord.y, 0)
        .scale(new THREE.Vector3(meterScale, meterScale, meterScale));
      const clipFromWorld = new THREE.Matrix4().fromArray(Array.from(options.defaultProjectionData.mainMatrix));
      camera.projectionMatrix.multiplyMatrices(clipFromWorld, worldFromMeters);
      renderer.resetState();
      renderer.render(scene, camera);
    },

    onRemove() {
      bodyGeometry.dispose();
      darkTrimGeometry.dispose();
      glassLightsGeometry.dispose();
      bodyMat.dispose();
      darkMat.dispose();
      glassMat.dispose();
      renderer?.dispose();
      renderer = null;
      mapRef.current = null;
    },
  };

  return {
    layer,
    updateVehicles(items, enabled) {
      latestItems = items;
      isEnabled = enabled;
    },
  };
}
