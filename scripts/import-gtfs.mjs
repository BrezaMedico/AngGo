import fs from "node:fs";
import path from "node:path";
import AdmZip from "adm-zip";

const GTFS_URL = "https://gtfs.transjakarta.co.id/files/file_gtfs.zip";
const OUT_FILE = path.resolve(process.cwd(), "src/data/jabodetabek-routes.json");
const EARTH_RADIUS_M = 6371000;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

function haversineMeters(a, b) {
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function parseCsv(text) {
  const cleaned = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((v) => v.length > 0)) rows.push(row);
  }

  const headers = rows[0] ?? [];
  return rows.slice(1).map((cols) => {
    const obj = {};
    for (let i = 0; i < headers.length; i += 1) {
      obj[headers[i]] = cols[i] ?? "";
    }
    return obj;
  });
}

function dedupePolyline(coords, minStepM = 8) {
  if (coords.length <= 2) return coords;
  const out = [coords[0]];
  for (let i = 1; i < coords.length - 1; i += 1) {
    if (haversineMeters(out[out.length - 1], coords[i]) >= minStepM) {
      out.push(coords[i]);
    }
  }
  const last = coords[coords.length - 1];
  if (haversineMeters(out[out.length - 1], last) >= 2) {
    out.push(last);
  }
  return out;
}

function polylineLengthM(coords) {
  let total = 0;
  for (let i = 1; i < coords.length; i += 1) {
    total += haversineMeters(coords[i - 1], coords[i]);
  }
  return total;
}

function snapToPolyline(pt, coords) {
  const latScale = Math.cos(toRad(pt[1])) * 111320;
  const lonScale = 111320;
  let bestDist = Infinity;
  let bestAlong = 0;
  let acc = 0;

  for (let i = 0; i < coords.length - 1; i += 1) {
    const a = coords[i];
    const b = coords[i + 1];
    const segLen = haversineMeters(a, b);
    const ax = (a[0] - pt[0]) * latScale;
    const ay = (a[1] - pt[1]) * lonScale;
    const bx = (b[0] - pt[0]) * latScale;
    const by = (b[1] - pt[1]) * lonScale;
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 0) {
      t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
    }
    const px = ax + t * dx;
    const py = ay + t * dy;
    const dist = Math.hypot(px, py);
    if (dist < bestDist) {
      bestDist = dist;
      bestAlong = acc + t * segLen;
    }
    acc += segLen;
  }
  return { distanceM: bestDist, distanceAlongM: bestAlong };
}

function splitLoopAtFarthest(coords, anchor) {
  if (coords.length < 10) {
    const mid = Math.floor(coords.length / 2);
    return [coords.slice(0, mid + 1), coords.slice(mid)];
  }
  // Anchor start closest to given coordinate
  let startIdx = 0;
  let minStartDist = Infinity;
  for (let i = 0; i < coords.length; i += 1) {
    const d = haversineMeters(coords[i], anchor);
    if (d < minStartDist) {
      minStartDist = d;
      startIdx = i;
    }
  }
  const rotated = [...coords.slice(startIdx), ...coords.slice(0, startIdx + 1)];
  let farIdx = Math.floor(rotated.length / 2);
  let maxDist = -1;
  for (let i = 4; i < rotated.length - 4; i += 1) {
    const d = haversineMeters(rotated[0], rotated[i]);
    if (d > maxDist) {
      maxDist = d;
      farIdx = i;
    }
  }
  return [rotated.slice(0, farIdx + 1), rotated.slice(farIdx)];
}

const CORRIDOR_SPECS = [
  {
    code: "JAK.10",
    name: "Tanah Abang - Kota",
    area: "Jakarta Pusat & Barat",
    outboundLabel: "Tanah Abang -> Kota",
    inboundLabel: "Kota -> Tanah Abang",
    originName: "Stasiun Tanah Abang",
    destName: "Kota Tua",
    fareIdr: 0,
    mode: "explicit",
    outboundShape: "JAK.10-R01_shp",
    inboundShape: "JAK.10-R02_shp",
  },
  {
    code: "JAK.07",
    name: "Tanah Abang - Grogol via Tawakal",
    area: "Jakarta Pusat & Barat",
    outboundLabel: "Tanah Abang -> Grogol",
    inboundLabel: "Grogol -> Tanah Abang",
    originName: "Stasiun Tanah Abang",
    destName: "Terminal Grogol",
    fareIdr: 0,
    mode: "explicit",
    outboundShape: "mlmt",
    inboundShape: "7ari",
  },
  {
    code: "JAK.09",
    name: "Tanah Abang - Karet via Roxy",
    area: "Jakarta Pusat & Selatan",
    outboundLabel: "Tanah Abang -> Karet",
    inboundLabel: "Karet -> Tanah Abang",
    originName: "Stasiun Tanah Abang",
    destName: "Karet Tengsin",
    fareIdr: 0,
    mode: "split",
    loopShape: "r3rd",
    anchor: [106.811, -6.1854],
  },
  {
    code: "JAK.11",
    name: "Tanah Abang - Kebayoran Lama",
    area: "Jakarta Pusat & Selatan",
    outboundLabel: "Tanah Abang -> Kebayoran Lama",
    inboundLabel: "Kebayoran Lama -> Tanah Abang",
    originName: "Stasiun Tanah Abang",
    destName: "Pasar Kebayoran Lama",
    fareIdr: 0,
    mode: "split",
    loopShape: "c2aq",
    anchor: [106.811, -6.1853],
  },
  {
    code: "JAK.48A",
    name: "Stasiun Tebet - Karet",
    area: "Jakarta Selatan",
    outboundLabel: "Stasiun Tebet -> Karet",
    inboundLabel: "Karet -> Stasiun Tebet",
    originName: "Stasiun Tebet",
    destName: "Karet Tengsin",
    fareIdr: 0,
    mode: "explicit",
    outboundShape: "2qkq",
    inboundShape: "1ap0",
  },
  {
    code: "JAK.102",
    name: "Blok M - Lebak Bulus",
    area: "Jakarta Selatan",
    outboundLabel: "Blok M -> Lebak Bulus",
    inboundLabel: "Lebak Bulus -> Blok M",
    originName: "Terminal Blok M",
    destName: "Terminal Lebak Bulus",
    fareIdr: 0,
    mode: "split",
    loopShape: "g2xm",
    anchor: [106.8021, -6.2428],
  },
  {
    code: "JAK.31",
    name: "Blok M - Andara",
    area: "Jakarta Selatan & Depok Perbatasan",
    outboundLabel: "Blok M -> Andara",
    inboundLabel: "Andara -> Blok M",
    originName: "Terminal Blok M",
    destName: "Andara Cinere",
    fareIdr: 0,
    mode: "explicit",
    outboundShape: "JAK.31-R01_shp",
    inboundShape: "JAK.31-R02_shp",
  },
  {
    code: "JAK.95",
    name: "Lebak Bulus - Pasar Minggu",
    area: "Jakarta Selatan",
    outboundLabel: "Lebak Bulus -> Pasar Minggu",
    inboundLabel: "Pasar Minggu -> Lebak Bulus",
    originName: "Terminal Lebak Bulus",
    destName: "Terminal Pasar Minggu",
    fareIdr: 0,
    mode: "split-reverse-pair",
    outboundShape: "JAK.95-R01_shp",
    loopShape: "2j62",
    anchor: [106.8446, -6.2825],
  },
  {
    code: "JAK.10A",
    name: "Gondangdia - Cikini via Salemba",
    area: "Jakarta Pusat",
    outboundLabel: "Gondangdia -> Cikini",
    inboundLabel: "Cikini -> Gondangdia",
    originName: "Stasiun Gondangdia",
    destName: "Stasiun Cikini / Salemba",
    fareIdr: 0,
    mode: "split",
    loopShape: "JAK.10A-L01_shp",
    anchor: [106.8313, -6.1894],
  },
];

async function main() {
  console.log(`Downloading GTFS from ${GTFS_URL}...`);
  const res = await fetch(GTFS_URL, {
    headers: { "User-Agent": "AngGo-GTFS-Importer/1.0" },
  });
  if (!res.ok) {
    throw new Error(`GTFS download failed: ${res.status} ${res.statusText}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const zip = new AdmZip(buf);

  const readEntry = (name) => {
    const entry = zip.getEntry(name);
    if (!entry) throw new Error(`Missing ${name} in GTFS zip`);
    return parseCsv(entry.getData().toString("utf8"));
  };

  console.log("Parsing GTFS tables...");
  const trips = readEntry("trips.txt");
  const shapes = readEntry("shapes.txt");
  const stops = readEntry("stops.txt");
  const stopTimes = readEntry("stop_times.txt");

  const stopsMap = new Map();
  for (const s of stops) {
    const lat = Number(s.stop_lat);
    const lng = Number(s.stop_lon);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
      stopsMap.set(s.stop_id, {
        stopId: s.stop_id,
        name: (s.stop_name || s.stop_id).trim(),
        lat,
        lng,
      });
    }
  }

  const shapePointsMap = new Map();
  const neededShapeIds = new Set();
  for (const spec of CORRIDOR_SPECS) {
    if (spec.outboundShape) neededShapeIds.add(spec.outboundShape);
    if (spec.inboundShape) neededShapeIds.add(spec.inboundShape);
    if (spec.loopShape) neededShapeIds.add(spec.loopShape);
  }

  for (const row of shapes) {
    if (!neededShapeIds.has(row.shape_id)) continue;
    const list = shapePointsMap.get(row.shape_id) ?? [];
    list.push({
      seq: Number(row.shape_pt_sequence),
      coord: [Number(row.shape_pt_lon), Number(row.shape_pt_lat)],
    });
    shapePointsMap.set(row.shape_id, list);
  }

  const targetRouteCodes = new Set(CORRIDOR_SPECS.map((s) => s.code));
  const tripIdsByRoute = new Map();
  for (const t of trips) {
    if (!targetRouteCodes.has(t.route_id)) continue;
    const set = tripIdsByRoute.get(t.route_id) ?? new Set();
    set.add(t.trip_id);
    tripIdsByRoute.set(t.route_id, set);
  }

  const allTargetTripIds = new Set();
  for (const s of tripIdsByRoute.values()) {
    for (const id of s) allTargetTripIds.add(id);
  }

  const stopIdsByRoute = new Map();
  for (const st of stopTimes) {
    if (!allTargetTripIds.has(st.trip_id)) continue;
    for (const [rcode, tset] of tripIdsByRoute.entries()) {
      if (tset.has(st.trip_id)) {
        const sset = stopIdsByRoute.get(rcode) ?? new Set();
        sset.add(st.stop_id);
        stopIdsByRoute.set(rcode, sset);
      }
    }
  }

  const getShapeCoords = (shapeId) => {
    const pts = shapePointsMap.get(shapeId);
    if (!pts || pts.length < 10) {
      throw new Error(`Shape ${shapeId} missing or too short`);
    }
    pts.sort((a, b) => a.seq - b.seq);
    return dedupePolyline(pts.map((p) => p.coord));
  };

  const directionalRoutes = [];
  let plateCounter = 1041;

  for (const spec of CORRIDOR_SPECS) {
    let outboundCoords;
    let inboundCoords;

    if (spec.mode === "explicit") {
      outboundCoords = getShapeCoords(spec.outboundShape);
      inboundCoords = getShapeCoords(spec.inboundShape);
    } else if (spec.mode === "split") {
      const fullLoop = getShapeCoords(spec.loopShape);
      const [partA, partB] = splitLoopAtFarthest(fullLoop, spec.anchor);
      outboundCoords = dedupePolyline(partA);
      inboundCoords = dedupePolyline(partB);
    } else {
      outboundCoords = getShapeCoords(spec.outboundShape);
      const fullLoop = getShapeCoords(spec.loopShape);
      const [pasarMingguToLebakBulus] = splitLoopAtFarthest(fullLoop, spec.anchor);
      inboundCoords = dedupePolyline(pasarMingguToLebakBulus);
    }

    const candidateStopIds = stopIdsByRoute.get(spec.code) ?? new Set();
    const candidateStops = [...candidateStopIds]
      .map((id) => stopsMap.get(id))
      .filter(Boolean);

    const buildDirectional = (direction, coords, originName, destName, dirLabel) => {
      const totalLengthM = Math.round(polylineLengthM(coords));
      const snapped = [];
      for (const st of candidateStops) {
        const snap = snapToPolyline([st.lng, st.lat], coords);
        if (snap.distanceM <= 140) {
          snapped.push({
            name: st.name,
            lat: Number(st.lat.toFixed(6)),
            lng: Number(st.lng.toFixed(6)),
            distanceAlongM: Math.round(snap.distanceAlongM),
          });
        }
      }
      snapped.sort((a, b) => a.distanceAlongM - b.distanceAlongM);

      const dedupedStops = [];
      for (const s of snapped) {
        const prev = dedupedStops[dedupedStops.length - 1];
        if (!prev || Math.abs(s.distanceAlongM - prev.distanceAlongM) >= 160) {
          dedupedStops.push(s);
        }
      }

      // Ensure start and end terminal waypoints always exist cleanly
      const startCoord = coords[0];
      const endCoord = coords[coords.length - 1];
      if (!dedupedStops.length || dedupedStops[0].distanceAlongM > 140) {
        dedupedStops.unshift({
          name: originName,
          lat: Number(startCoord[1].toFixed(6)),
          lng: Number(startCoord[0].toFixed(6)),
          distanceAlongM: 0,
        });
      }
      const lastStop = dedupedStops[dedupedStops.length - 1];
      if (!lastStop || totalLengthM - lastStop.distanceAlongM > 140) {
        dedupedStops.push({
          name: destName,
          lat: Number(endCoord[1].toFixed(6)),
          lng: Number(endCoord[0].toFixed(6)),
          distanceAlongM: totalLengthM,
        });
      }

      const routeId = `${spec.code}-${direction}`;
      const waypoints = dedupedStops.map((w, idx) => ({
        id: `${routeId}-WP-${String(idx + 1).padStart(2, "0")}`,
        sequence: idx + 1,
        name: w.name,
        lat: w.lat,
        lng: w.lng,
        distanceAlongM: w.distanceAlongM,
        isTransferHub: false,
      }));

      const vehicles = [0, 1, 2].map((vIdx) => {
        const plateNum = plateCounter++;
        const frac = [0.14, 0.48, 0.79][vIdx];
        const speedMps = Number((5.4 + ((plateNum % 5) * 0.35)).toFixed(2));
        return {
          id: `${routeId}-V${vIdx + 1}`,
          code: `${spec.code.replace(".", "")}-${vIdx + 1}`,
          plateNumber: `B ${plateNum} JKL`,
          initialOffsetM: Math.round(totalLengthM * frac),
          speedMps,
        };
      });

      return {
        id: routeId,
        code: spec.code,
        name: spec.name,
        area: spec.area,
        direction,
        directionLabel: dirLabel,
        originName,
        destName,
        fareIdr: spec.fareIdr,
        totalLengthM,
        polyline: coords.map(([lng, lat]) => [
          Number(lng.toFixed(6)),
          Number(lat.toFixed(6)),
        ]),
        waypoints,
        vehicles,
      };
    };

    directionalRoutes.push(
      buildDirectional("OUTBOUND", outboundCoords, spec.originName, spec.destName, spec.outboundLabel),
      buildDirectional("INBOUND", inboundCoords, spec.destName, spec.originName, spec.inboundLabel)
    );
  }

  // Mark transfer hub waypoints where another route code passes within 300 m
  for (const r1 of directionalRoutes) {
    for (const wp of r1.waypoints) {
      for (const r2 of directionalRoutes) {
        if (r1.code === r2.code) continue;
        const snap = snapToPolyline([wp.lng, wp.lat], r2.polyline);
        if (snap.distanceM <= 300) {
          wp.isTransferHub = true;
          break;
        }
      }
    }
  }

  // Sanity assertions
  for (const r of directionalRoutes) {
    if (r.polyline.length < 30) {
      throw new Error(`Route ${r.id} has too few vertices: ${r.polyline.length}`);
    }
    if (r.waypoints.length < 4) {
      throw new Error(`Route ${r.id} has too few waypoints: ${r.waypoints.length}`);
    }
  }

  const output = {
    source: {
      name: "Transjakarta & Mikrotrans (JakLingko) Official Static GTFS",
      url: GTFS_URL,
      importedAt: new Date().toISOString(),
    },
    routes: directionalRoutes,
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(output, null, 2), "utf8");
  console.log(
    `Imported ${directionalRoutes.length} directional routes (${CORRIDOR_SPECS.length} corridors) -> ${OUT_FILE}`
  );
  for (const r of directionalRoutes) {
    const hubs = r.waypoints.filter((w) => w.isTransferHub).length;
    console.log(
      `  ${r.id.padEnd(18)} | ${String(r.polyline.length).padStart(4)} pts | ${(r.totalLengthM / 1000).toFixed(2)} km | ${String(r.waypoints.length).padStart(2)} stops (${hubs} hubs)`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

