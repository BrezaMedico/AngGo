import fs from "node:fs";
import path from "node:path";
import AdmZip from "adm-zip";

const GTFS_URL = "https://gtfs.transjakarta.co.id/files/file_gtfs.zip";
const OUT_FILE = path.resolve(process.cwd(), "src/data/mock/jabodetabek-routes.json");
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

function toHm(hms) {
  if (!hms || !hms.includes(":")) return "05:00";
  const [h, m] = hms.split(":");
  return `${h.padStart(2, "0")}:${m.padStart(2, "0")}`;
}

const CORRIDOR_SPECS = [
  {
    code: "JAK.10",
    name: "Tanah Abang - Kota",
    area: "Jakarta Pusat & Barat",
    region: "DKI Jakarta",
    color: "#0B6E75",
    outboundLabel: "Tanah Abang -> Kota",
    inboundLabel: "Kota -> Tanah Abang",
    originName: "Stasiun Tanah Abang",
    destName: "Kota Tua",
    mode: "explicit",
    outboundShape: "JAK.10-R01_shp",
    inboundShape: "JAK.10-R02_shp",
  },
  {
    code: "JAK.07",
    name: "Tanah Abang - Grogol via Tawakal",
    area: "Jakarta Pusat & Barat",
    region: "DKI Jakarta",
    color: "#D95F02",
    outboundLabel: "Tanah Abang -> Grogol",
    inboundLabel: "Grogol -> Tanah Abang",
    originName: "Stasiun Tanah Abang",
    destName: "Terminal Grogol",
    mode: "explicit",
    outboundShape: "mlmt",
    inboundShape: "7ari",
  },
  {
    code: "JAK.09",
    name: "Tanah Abang - Karet via Roxy",
    area: "Jakarta Pusat & Selatan",
    region: "DKI Jakarta",
    color: "#1D4ED8",
    outboundLabel: "Tanah Abang -> Karet",
    inboundLabel: "Karet -> Tanah Abang",
    originName: "Stasiun Tanah Abang",
    destName: "Karet Tengsin",
    mode: "split",
    loopShape: "r3rd",
    anchor: [106.811, -6.1854],
  },
  {
    code: "JAK.11",
    name: "Tanah Abang - Kebayoran Lama",
    area: "Jakarta Pusat & Selatan",
    region: "DKI Jakarta",
    color: "#B91C1C",
    outboundLabel: "Tanah Abang -> Kebayoran Lama",
    inboundLabel: "Kebayoran Lama -> Tanah Abang",
    originName: "Stasiun Tanah Abang",
    destName: "Pasar Kebayoran Lama",
    mode: "split",
    loopShape: "c2aq",
    anchor: [106.811, -6.1853],
  },
  {
    code: "JAK.10A",
    name: "Gondangdia - Cikini via Salemba",
    area: "Jakarta Pusat",
    region: "DKI Jakarta",
    color: "#7C3AED",
    outboundLabel: "Gondangdia -> Cikini",
    inboundLabel: "Cikini -> Gondangdia",
    originName: "Stasiun Gondangdia",
    destName: "Stasiun Cikini / Salemba",
    mode: "split",
    loopShape: "JAK.10A-L01_shp",
    anchor: [106.8313, -6.1894],
  },
  {
    code: "JAK.48A",
    name: "Stasiun Tebet - Karet",
    area: "Jakarta Selatan",
    region: "DKI Jakarta",
    color: "#059669",
    outboundLabel: "Stasiun Tebet -> Karet",
    inboundLabel: "Karet -> Stasiun Tebet",
    originName: "Stasiun Tebet",
    destName: "Karet Tengsin",
    mode: "explicit",
    outboundShape: "2qkq",
    inboundShape: "1ap0",
  },
  {
    code: "JAK.102",
    name: "Blok M - Lebak Bulus",
    area: "Jakarta Selatan",
    region: "DKI Jakarta",
    color: "#0369A1",
    outboundLabel: "Blok M -> Lebak Bulus",
    inboundLabel: "Lebak Bulus -> Blok M",
    originName: "Terminal Blok M",
    destName: "Terminal Lebak Bulus",
    mode: "split",
    loopShape: "g2xm",
    anchor: [106.8021, -6.2428],
  },
  {
    code: "JAK.31",
    name: "Blok M - Andara",
    area: "Jakarta Selatan & Depok Perbatasan",
    region: "DKI Jakarta & Depok",
    color: "#C2410C",
    outboundLabel: "Blok M -> Andara",
    inboundLabel: "Andara -> Blok M",
    originName: "Terminal Blok M",
    destName: "Andara Cinere",
    mode: "explicit",
    outboundShape: "JAK.31-R01_shp",
    inboundShape: "JAK.31-R02_shp",
  },
  {
    code: "JAK.95",
    name: "Lebak Bulus - Pasar Minggu",
    area: "Jakarta Selatan",
    region: "DKI Jakarta",
    color: "#6D28D9",
    outboundLabel: "Lebak Bulus -> Pasar Minggu",
    inboundLabel: "Pasar Minggu -> Lebak Bulus",
    originName: "Terminal Lebak Bulus",
    destName: "Terminal Pasar Minggu",
    mode: "split-reverse-pair",
    outboundShape: "JAK.95-R01_shp",
    loopShape: "2j62",
    anchor: [106.8446, -6.2825],
  },
  {
    code: "JAK.44",
    name: "Andara - Stasiun Universitas Pancasila",
    area: "Jakarta Selatan & Depok",
    region: "DKI Jakarta & Depok",
    color: "#15803D",
    outboundLabel: "Andara -> St. Univ. Pancasila",
    inboundLabel: "St. Univ. Pancasila -> Andara",
    originName: "Andara",
    destName: "Stasiun Universitas Pancasila",
    mode: "split",
    loopShape: "lthf",
    anchor: [106.8006, -6.328],
  },
  {
    code: "JAK.32",
    name: "Joglo - Lebak Bulus",
    area: "Jakarta Barat & Selatan",
    region: "DKI Jakarta",
    color: "#BE185D",
    outboundLabel: "Joglo -> Lebak Bulus",
    inboundLabel: "Lebak Bulus -> Joglo",
    originName: "Joglo",
    destName: "Terminal Lebak Bulus",
    mode: "explicit",
    outboundShape: "87bt",
    inboundShape: "ancm",
  },
  {
    code: "JAK.51",
    name: "Taman Kota - Budi Luhur",
    area: "Jakarta Barat & Tangerang Perbatasan",
    region: "DKI Jakarta & Tangerang",
    color: "#A16207",
    outboundLabel: "Taman Kota -> Budi Luhur",
    inboundLabel: "Budi Luhur -> Taman Kota",
    originName: "Taman Kota",
    destName: "Kampus Budi Luhur",
    mode: "split",
    loopShape: "JAK.51-L01_shp",
    anchor: [106.729, -6.2007],
  },
  {
    code: "JAK.107",
    name: "Jembatan Garden - Puri Beta",
    area: "Jakarta Barat & Kota Tangerang",
    region: "DKI Jakarta & Tangerang",
    color: "#0F766E",
    outboundLabel: "Jembatan Garden -> Puri Beta",
    inboundLabel: "Puri Beta -> Jembatan Garden",
    originName: "Jembatan Garden",
    destName: "CBD Ciledug / Puri Beta",
    mode: "explicit",
    outboundShape: "ccie",
    inboundShape: "gsvw",
  },
  {
    code: "JAK.06",
    name: "Kampung Rambutan - Pondok Gede",
    area: "Jakarta Timur & Kota Bekasi",
    region: "DKI Jakarta & Bekasi",
    color: "#9333EA",
    outboundLabel: "Kp. Rambutan -> Pondok Gede",
    inboundLabel: "Pondok Gede -> Kp. Rambutan",
    originName: "Terminal Kampung Rambutan",
    destName: "Pondok Gede",
    mode: "explicit",
    outboundShape: "v2zc",
    inboundShape: "r8tj",
  },
  {
    code: "JAK.85",
    name: "Cipinang Indah - Bintara",
    area: "Jakarta Timur & Kota Bekasi",
    region: "DKI Jakarta & Bekasi",
    color: "#E11D48",
    outboundLabel: "Cipinang Indah -> Bintara",
    inboundLabel: "Bintara -> Cipinang Indah",
    originName: "Cipinang Indah",
    destName: "Bintara (Bekasi Barat)",
    mode: "split-reverse-pair",
    outboundShape: "JAK.85-R02_shp",
    loopShape: "2gvz",
    anchor: [106.9524, -6.2195],
  },
  {
    code: "JAK.01",
    name: "Tanjung Priok - Plumpang",
    area: "Jakarta Utara",
    region: "DKI Jakarta",
    color: "#2563EB",
    outboundLabel: "Tanjung Priok -> Plumpang",
    inboundLabel: "Plumpang -> Tanjung Priok",
    originName: "Terminal Tanjung Priok",
    destName: "Plumpang",
    mode: "split",
    loopShape: "b98y",
    anchor: [106.8834, -6.1096],
  },
];

const EXCLUDED_ROUTES = [
  {
    area: "Kota & Kabupaten Bogor (Angkot 01-32)",
    reason: "Tidak ada feed GTFS resmi Dishub Bogor; query Overpass API (route=share_taxi/minibus) gagal HTTP 502/504 sehingga geometri tidak dapat diverifikasi.",
  },
  {
    area: "Kota Depok Lokal (D01-D15, non-Mikrotrans)",
    reason: "Tidak tersedia dalam GTFS resmi Transjakarta dan query Overpass lokal tidak merespons; hanya koridor terverifikasi perbatasan Depok (JAK.31, JAK.44) yang ditampilkan.",
  },
  {
    area: "Kota Tangerang, Tangerang Selatan & Bekasi Lokal (B01-R10, K01-K12)",
    reason: "Tidak ada publikasi GTFS resmi pemda yang lengkap untuk trayek non-Mikrotrans; koridor terverifikasi yang melayani perbatasan Tangerang/Bekasi (JAK.06, JAK.51, JAK.85, JAK.107) diimpor dari GTFS resmi.",
  },
];

async function main() {
  console.log(`Downloading GTFS from ${GTFS_URL}...`);
  const res = await fetch(GTFS_URL, {
    headers: { "User-Agent": "AngGo-GTFS-Importer/2.0" },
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
  const frequencies = readEntry("frequencies.txt");
  const fareRules = readEntry("fare_rules.txt");
  const fareAttributes = readEntry("fare_attributes.txt");

  const farePriceById = new Map(fareAttributes.map((f) => [f.fare_id, Number(f.price)]));
  const fareByRoute = new Map();
  for (const fr of fareRules) {
    if (fr.route_id && farePriceById.has(fr.fare_id)) {
      fareByRoute.set(fr.route_id, farePriceById.get(fr.fare_id));
    }
  }

  const freqByTrip = new Map();
  for (const f of frequencies) {
    const arr = freqByTrip.get(f.trip_id) ?? [];
    arr.push(f);
    freqByTrip.set(f.trip_id, arr);
  }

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

  const fetchedAt = new Date().toISOString();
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
      const [partB] = splitLoopAtFarthest(fullLoop, spec.anchor);
      inboundCoords = dedupePolyline(partB);
    }

    const rTrips = [...(tripIdsByRoute.get(spec.code) ?? [])];
    const freqRows = rTrips.flatMap((tid) => freqByTrip.get(tid) ?? []);
    const starts = freqRows.map((f) => toHm(f.start_time)).sort();
    const ends = freqRows.map((f) => toHm(f.end_time)).sort();
    const hasOfficialHours = starts.length > 0 && ends.length > 0;
    const operatingHours = {
      openWib: hasOfficialHours ? starts[0] : "05:00",
      closeWib: hasOfficialHours ? ends[ends.length - 1] : "21:00",
      timezone: "Asia/Jakarta",
      isEstimated: !hasOfficialHours,
    };

    const rawFare = fareByRoute.get(spec.code);
    const fareIdr = typeof rawFare === "number" && !Number.isNaN(rawFare) ? rawFare : 0;
    const fareType = typeof rawFare === "number" ? "official" : "estimated";

    const candidateStopIds = stopIdsByRoute.get(spec.code) ?? new Set();
    const candidateStops = [...candidateStopIds]
      .map((id) => stopsMap.get(id))
      .filter(Boolean);

    const outLenM = Math.round(polylineLengthM(outboundCoords));
    const inLenM = Math.round(polylineLengthM(inboundCoords));
    const totalRoundTripM = outLenM + inLenM;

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
      const pairRouteId = `${spec.code}-${direction === "OUTBOUND" ? "INBOUND" : "OUTBOUND"}`;
      const waypoints = dedupedStops.map((w, idx) => ({
        id: `${routeId}-WP-${String(idx + 1).padStart(2, "0")}`,
        sequence: idx + 1,
        name: w.name,
        lat: w.lat,
        lng: w.lng,
        distanceAlongM: w.distanceAlongM,
        isTransferHub: false,
      }));

      // Seed 6 deterministic round-trip vehicles on OUTBOUND (shared with pairRouteId INBOUND)
      const vehicles =
        direction === "OUTBOUND"
          ? [0, 1, 2, 3, 4, 5].map((slotIdx) => {
              const plateNum = plateCounter++;
              const frac = slotIdx / 6 + 0.04;
              // 16 - 27 km/h realistic urban Mikrotrans speed (4.5 - 7.5 m/s)
              const speedMps = Number((4.5 + ((plateNum % 7) * 0.45)).toFixed(2));
              const dwellSec = 24 + ((plateNum % 4) * 9);
              return {
                id: `${spec.code}-F${slotIdx + 1}`,
                code: `${spec.code.replace(".", "")}-${slotIdx + 1}`,
                plateNumber: `B ${plateNum} JKL`,
                corridorCode: spec.code,
                fleetSlotIndex: slotIdx,
                initialOffsetM: Math.round((totalRoundTripM * frac) % outLenM),
                phaseFrac: Number(frac.toFixed(4)),
                speedMps,
                dwellSec,
              };
            })
          : [];

      return {
        id: routeId,
        code: spec.code,
        name: spec.name,
        area: spec.area,
        region: spec.region,
        color: spec.color,
        direction,
        pairRouteId,
        isLoop: spec.mode === "split",
        directionLabel: dirLabel,
        originName,
        destName,
        operatingHours,
        fareIdr,
        fareType,
        fareNote: fareType === "official" ? "Gratis (Tarif resmi Mikrotrans JakLingko Rp 0)" : "Perkiraan",
        source: "GTFS Resmi PT Transportasi Jakarta (JakLingko)",
        sourceUrl: GTFS_URL,
        fetchedAt,
        license: "Data Terbuka GTFS PT Transportasi Jakarta",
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

  for (const r of directionalRoutes) {
    if (r.polyline.length < 25) {
      throw new Error(`Route ${r.id} has too few vertices: ${r.polyline.length}`);
    }
    if (r.waypoints.length < 3) {
      throw new Error(`Route ${r.id} has too few waypoints: ${r.waypoints.length}`);
    }
  }

  const output = {
    source: {
      name: "PT Transportasi Jakarta Official Static GTFS",
      url: GTFS_URL,
      license: "Data Terbuka GTFS PT Transportasi Jakarta",
      importedAt: fetchedAt,
    },
    excludedRoutes: EXCLUDED_ROUTES,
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
      `  ${r.id.padEnd(18)} | ${r.color} | ${r.operatingHours.openWib}-${r.operatingHours.closeWib} | pts=${String(r.polyline.length).padStart(3)} | ${(r.totalLengthM / 1000).toFixed(2)}km | stops=${String(r.waypoints.length).padStart(2)} (${hubs} hubs)`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
