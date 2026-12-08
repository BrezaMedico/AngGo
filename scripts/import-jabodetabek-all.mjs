import fs from "node:fs";
import path from "node:path";
import AdmZip from "adm-zip";

const GTFS_TJ_URL = "https://gtfs.transjakarta.co.id/files/file_gtfs.zip";
const OVERPASS_URLS = [
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];
const BOGORKAB_GIS_URL =
  "https://geoportal.bogorkab.go.id/server/rest/services/Kabisa_Latest/tematik_sektoral_03092026/MapServer/22/query?where=1%3D1&outFields=FID,Nama,Keterangan&outSR=4326&returnGeometry=true&f=json";
const BOGOR_GTFS_BASE =
  "https://raw.githubusercontent.com/michielbdejong/bogor-angkot-gtfs/master/gtfs";

const OUT_DIR = path.resolve(process.cwd(), "src/data/regions");
const STRICT_BOUNDS = { minLat: -6.78, maxLat: -5.98, minLng: 106.34, maxLng: 107.22 };
const EXTERNAL_KEYWORDS =
  /\b(karawang|cikampek|cianjur|cipanas|sukabumi|cicurug|pelabuhanratu|serang|merak|cilegon|rangkasbitung|kabupaten\s+lebak|lebak\s+banten|purwakarta|bandung)\b/i;

const REGION_LIST = [
  { slug: "dki-jakarta", label: "DKI Jakarta" },
  { slug: "kota-bogor", label: "Kota Bogor" },
  { slug: "kab-bogor", label: "Kabupaten Bogor" },
  { slug: "kota-depok", label: "Kota Depok" },
  { slug: "kota-tangerang", label: "Kota Tangerang" },
  { slug: "kab-tangerang", label: "Kabupaten Tangerang" },
  { slug: "kota-tangerang-selatan", label: "Kota Tangerang Selatan" },
  { slug: "kota-bekasi", label: "Kota Bekasi" },
  { slug: "kab-bekasi", label: "Kabupaten Bekasi" },
];

const CURATED_PALETTE = [
  "#0B6E75", "#D95F02", "#1D4ED8", "#B91C1C",
  "#7C3AED", "#059669", "#0369A1", "#C2410C",
  "#6D28D9", "#15803D", "#BE185D", "#A16207",
];

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

function haversineMeters(a, b) {
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371000 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function polylineLengthM(coords) {
  let sum = 0;
  for (let i = 1; i < coords.length; i += 1) sum += haversineMeters(coords[i - 1], coords[i]);
  return sum;
}

function dedupePolyline(coords, minStepM = 18) {
  if (coords.length <= 2) return coords.map(([x, y]) => [Number(x.toFixed(5)), Number(y.toFixed(5))]);
  const out = [coords[0]];
  for (let i = 1; i < coords.length - 1; i += 1) {
    if (haversineMeters(out[out.length - 1], coords[i]) >= minStepM) out.push(coords[i]);
  }
  const last = coords[coords.length - 1];
  if (haversineMeters(out[out.length - 1], last) >= 4) out.push(last);
  return out.map(([x, y]) => [Number(x.toFixed(5)), Number(y.toFixed(5))]);
}

function insideBounds(pt) {
  return (
    pt[0] >= STRICT_BOUNDS.minLng &&
    pt[0] <= STRICT_BOUNDS.maxLng &&
    pt[1] >= STRICT_BOUNDS.minLat &&
    pt[1] <= STRICT_BOUNDS.maxLat
  );
}

function passesStrictJabodetabek(coords, textBlob) {
  if (EXTERNAL_KEYWORDS.test(textBlob)) return false;
  if (!coords || coords.length < 8) return false;
  let validCount = 0;
  for (const pt of coords) {
    if (insideBounds(pt)) validCount += 1;
  }
  return validCount / coords.length >= 0.95;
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
      if (ch === '"' && next === '"') { cell += '"'; i += 1; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") {
      row.push(cell);
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = []; cell = "";
    } else if (ch !== "\r") cell += ch;
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((v) => v.length > 0)) rows.push(row);
  }
  const hdr = rows[0] ?? [];
  return rows.slice(1).map((cols) => {
    const o = {};
    for (let i = 0; i < hdr.length; i += 1) o[hdr[i]] = cols[i] ?? "";
    return o;
  });
}

function splitLoopAtFarthest(coords, anchor) {
  if (coords.length < 10) {
    const mid = Math.floor(coords.length / 2);
    return [coords.slice(0, mid + 1), coords.slice(mid)];
  }
  let startIdx = 0;
  let minD = Infinity;
  if (anchor) {
    for (let i = 0; i < coords.length; i += 1) {
      const d = haversineMeters(coords[i], anchor);
      if (d < minD) { minD = d; startIdx = i; }
    }
  }
  const rotated = [...coords.slice(startIdx), ...coords.slice(0, startIdx + 1)];
  let farIdx = Math.floor(rotated.length / 2);
  let maxD = -1;
  for (let i = 3; i < rotated.length - 3; i += 1) {
    const d = haversineMeters(rotated[0], rotated[i]);
    if (d > maxD) { maxD = d; farIdx = i; }
  }
  return [rotated.slice(0, farIdx + 1), rotated.slice(farIdx)];
}

function chainOsmWays(wayArrays) {
  const valid = wayArrays.filter((w) => w.length >= 2);
  if (valid.length === 0) return [];
  let chain = [...valid[0]];
  if (valid.length > 1) {
    const w1 = valid[1];
    const startToNext = Math.min(haversineMeters(chain[0], w1[0]), haversineMeters(chain[0], w1[w1.length - 1]));
    const endToNext = Math.min(haversineMeters(chain[chain.length - 1], w1[0]), haversineMeters(chain[chain.length - 1], w1[w1.length - 1]));
    if (startToNext + 10 < endToNext) chain.reverse();
  }
  for (let i = 1; i < valid.length; i += 1) {
    const next = [...valid[i]];
    const tail = chain[chain.length - 1];
    const dFwd = haversineMeters(tail, next[0]);
    const dRev = haversineMeters(tail, next[next.length - 1]);
    if (dRev < dFwd) next.reverse();
    const minGap = Math.min(dFwd, dRev);
    if (minGap > 450 && chain.length > 20) continue; // skip detached fragment
    chain.push(...next.slice(1));
  }
  return chain;
}

function synthesizeWaypoints(routeId, coords, originName, destName) {
  const total = Math.round(polylineLengthM(coords));
  const picks = [0, 0.25, 0.5, 0.75, 1];
  return picks.map((frac, idx) => {
    const pIdx = Math.min(coords.length - 1, Math.round(frac * (coords.length - 1)));
    const pt = coords[pIdx];
    const label =
      idx === 0 ? originName : idx === picks.length - 1 ? destName : `Halte ${routeId.split("-")[0]} #${idx}`;
    return {
      id: `${routeId}-WP-${String(idx + 1).padStart(2, "0")}`,
      sequence: idx + 1,
      name: label,
      lat: pt[1],
      lng: pt[0],
      distanceAlongM: Math.round(total * frac),
      isTransferHub: idx === 0 || idx === picks.length - 1,
    };
  });
}

const SPEED_TIERS_MPS = [3.6, 5.0, 6.4, 7.8, 9.1, 9.9, 4.3, 7.1];

function resolveIdentity(regionSlug, code, isGovDepok) {
  if (regionSlug === "dki-jakarta") {
    if (code.startsWith("JAK.")) {
      return { color: "#0EA5E9", fleetColorName: "Biru Muda – Putih (Mikrotrans JakLingko)", operator: "PT Transportasi Jakarta (Mikrotrans)" };
    }
    return { color: "#B91C1C", fleetColorName: "Merah (KWK Jakarta)", operator: "Koperasi Wahana Kalpika (KWK)" };
  }
  if (regionSlug === "kota-bogor") return { color: "#15803D", fleetColorName: "Hijau (Angkot Kota Bogor)" };
  if (regionSlug === "kab-bogor") return { color: "#0284C7", fleetColorName: "Biru (Angkot Kab. Bogor)" };
  if (regionSlug === "kota-depok") {
    return isGovDepok || code === "D10A"
      ? { color: "#0284C7", fleetColorName: "Biru – Putih (Mikro Trans Depok)" }
      : { color: "#0EA5E9", fleetColorName: "Biru Muda (Angkot Depok)" };
  }
  if (regionSlug === "kota-tangerang") {
    if (code === "A02") return { color: "#B91C1C", fleetColorName: "Merah (Angkot Tangerang)" };
    if (code === "B01" || code === "B02") return { color: "#0284C7", fleetColorName: "Biru – Putih (Angkot Tangerang)" };
    return { color: "#15803D", fleetColorName: "Hijau – Biru (Angkot Tangerang)" };
  }
  if (regionSlug === "kab-tangerang") {
    if (code === "A03" || code === "A04" || code === "F03") return { color: "#0284C7", fleetColorName: "Biru – Putih (Angkot Kab. Tangerang)" };
    return { color: "#CA8A04", fleetColorName: "Kuning – Hijau (Angkot Kab. Tangerang)" };
  }
  if (regionSlug === "kota-tangerang-selatan") {
    if (code === "C05" || code === "C09") return { color: "#B91C1C", fleetColorName: "Merah (KWK / Ciledug–Tangsel)" };
    if (code === "D16A") return { color: "#B91C1C", fleetColorName: "Merah – Putih (Angkot Tangsel)" };
    return { color: "#0369A1", fleetColorName: "Putih Strip Biru (Angkot Tangsel)" };
  }
  return { color: "#EA580C", fleetColorName: "Oranye – Merah Bata (KOASI Bekasi)", operator: "KOASI Bekasi" };
}

function buildFleetSeeds(corridorKey, count, totalRoundTripM, outLenM, seedNum, platePrefix = "B") {
  return Array.from({ length: count }, (_, slotIdx) => {
    const num = seedNum + slotIdx * 3;
    const frac = slotIdx / count + 0.04;
    const speedMps = SPEED_TIERS_MPS[(seedNum + slotIdx * 3) % SPEED_TIERS_MPS.length];
    const dwellSec = 20 + ((num % 5) * 8);
    return {
      id: `${corridorKey}-F${slotIdx + 1}`,
      code: `${corridorKey.replace(/[^A-Z0-9]/gi, "").slice(0, 8)}-${slotIdx + 1}`,
      plateNumber: `${platePrefix} ${1040 + ((num * 73) % 8900)} ANG`,
      corridorCode: corridorKey,
      fleetSlotIndex: slotIdx,
      initialOffsetM: Math.round((totalRoundTripM * frac) % Math.max(1, outLenM)),
      phaseFrac: Number(frac.toFixed(4)),
      speedMps,
      dwellSec,
    };
  });
}

function classifyRegionsByCoords(coords, textHint, explicitSlug) {
  const counts = {
    "dki-jakarta": 0, "kota-bogor": 0, "kab-bogor": 0, "kota-depok": 0,
    "kota-tangerang": 0, "kab-tangerang": 0, "kota-tangerang-selatan": 0,
    "kota-bekasi": 0, "kab-bekasi": 0,
  };
  for (const [lng, lat] of coords) {
    if (lat < -6.545 && lng >= 106.74 && lng <= 106.86) counts["kota-bogor"] += 1;
    else if (lat < -6.44 && lng >= 106.45) counts["kab-bogor"] += 1;
    else if (lat >= -6.45 && lat < -6.345 && lng >= 106.73 && lng <= 106.91) counts["kota-depok"] += 1;
    else if (lat >= -6.36 && lat < -6.22 && lng >= 106.64 && lng < 106.765) counts["kota-tangerang-selatan"] += 1;
    else if (lng < 106.58) counts["kab-tangerang"] += 1;
    else if (lng >= 106.58 && lng < 106.725 && lat >= -6.23) counts["kota-tangerang"] += 1;
    else if (lng >= 107.035 && lat >= -6.42) counts["kab-bekasi"] += 1;
    else if (lng >= 106.915 && lng < 107.035 && lat >= -6.42) counts["kota-bekasi"] += 1;
    else counts["dki-jakarta"] += 1;
  }

  let primarySlug = explicitSlug;
  if (!primarySlug) {
    if (/angkutan kota bogor/i.test(textHint)) primarySlug = "kota-bogor";
    else if (/kabupaten bogor/i.test(textHint)) primarySlug = "kab-bogor";
    else if (/trans depok|d10a|depok/i.test(textHint) && counts["kota-depok"] > 0) primarySlug = "kota-depok";
    else if (/tangerang selatan|serpong|ciputat|ceger|arinda|bsd/i.test(textHint) && counts["kota-tangerang-selatan"] > 5) primarySlug = "kota-tangerang-selatan";
    else if (/balaraja|tigaraksa|kronjo|kresek|citra raya|tanjung pasir|parung panjang|cikupa/i.test(textHint)) primarySlug = "kab-tangerang";
    else if (/cikokol|cimone|ciledug|poris|karawaci/i.test(textHint) && !/jak\./i.test(textHint)) primarySlug = "kota-tangerang";
    else if (/cibitung|cikarang|tambun|kompas\/sku/i.test(textHint)) primarySlug = "kab-bekasi";
    else if (/k02a|k11a|k11b|rawalumbu|narogong|komsen|bekasi/i.test(textHint) && !/jak\./i.test(textHint)) primarySlug = "kota-bekasi";
    else {
      primarySlug = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    }
  }

  const labelBySlug = Object.fromEntries(REGION_LIST.map((r) => [r.slug, r.label]));
  const secondaries = [];
  for (const [slug, n] of Object.entries(counts)) {
    if (slug !== primarySlug && n >= Math.max(8, Math.round(coords.length * 0.14))) {
      secondaries.push(labelBySlug[slug]);
    }
  }
  return {
    regionSlug: primarySlug,
    region: labelBySlug[primarySlug],
    secondaryRegions: secondaries,
    isCrossBorder: secondaries.length > 0,
  };
}

async function fetchRetry(url, opts = {}, retries = 2) {
  let lastErr;
  for (let i = 0; i <= retries; i += 1) {
    try {
      const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(40000) });
      if (res.ok || i === retries) return res;
    } catch (e) {
      lastErr = e;
    }
    await new Promise((r) => setTimeout(r, 800 * (i + 1)));
  }
  throw lastErr ?? new Error(`Fetch failed for ${url}`);
}

function makeDirectionalPair(params, seedBase) {
  const outCoords = dedupePolyline(params.outboundCoords, 22);
  const inCoords = dedupePolyline(params.inboundCoords ?? [...outCoords].reverse(), 22);
  if (outCoords.length < 8 || inCoords.length < 8) return [];
  const allPts = [...outCoords, ...inCoords];
  if (!passesStrictJabodetabek(allPts, `${params.code} ${params.name}`)) return [];

  const outLen = Math.round(polylineLengthM(outCoords));
  const inLen = Math.round(polylineLengthM(inCoords));
  if (outLen < 500 || inLen < 500) return [];

  const cls = classifyRegionsByCoords(allPts, `${params.networkHint ?? ""} ${params.name}`, params.explicitRegionSlug);
  const idPrefix = params.code.startsWith("JAK.")
    ? params.code
    : `${cls.regionSlug}-${params.code.replace(/[^a-zA-Z0-9.]/g, "")}`.toUpperCase();
  const platePrefix = cls.regionSlug === "kota-bogor" || cls.regionSlug === "kab-bogor" ? "F" : "B";
  const defaultCount = cls.regionSlug.startsWith("kab-") ? 5 : 7;
  const identity = resolveIdentity(cls.regionSlug, params.code, params.fleetCategory === "PEMERINTAH");
  const fleet = buildFleetSeeds(idPrefix, params.vehicleCount ?? defaultCount, outLen + inLen, outLen, seedBase, platePrefix);

  const buildOne = (dir, coords, lenM, orig, dest, dirLabel, wps) => {
    const rid = `${idPrefix}-${dir}`;
    const pairId = `${idPrefix}-${dir === "OUTBOUND" ? "INBOUND" : "OUTBOUND"}`;
    return {
      id: rid,
      code: params.code,
      name: params.name,
      area: cls.secondaryRegions.length ? `${cls.region} ↔ ${cls.secondaryRegions[0]}` : cls.region,
      region: cls.region,
      regionSlug: cls.regionSlug,
      secondaryRegions: cls.secondaryRegions,
      isCrossBorder: cls.isCrossBorder,
      fleetCategory: params.fleetCategory,
      operator: identity.operator ?? params.operator,
      fleetColorName: identity.fleetColorName,
      color: identity.color,
      direction: dir,
      pairRouteId: pairId,
      isLoop: Boolean(params.isLoop),
      directionLabel: dirLabel,
      originName: orig,
      destName: dest,
      operatingHours: params.operatingHours,
      fareIdr: params.fareIdr,
      fareType: params.fareType,
      fareNote: params.fareNote,
      source: params.source,
      sourceUrl: params.sourceUrl,
      fetchedAt: params.fetchedAt,
      license: params.license,
      totalLengthM: lenM,
      polyline: coords,
      waypoints: wps ?? synthesizeWaypoints(rid, coords, orig, dest),
      vehicles: dir === "OUTBOUND" ? fleet : [],
    };
  };

  return [
    buildOne("OUTBOUND", outCoords, outLen, params.originName, params.destName, `${params.originName} -> ${params.destName}`, params.outWaypoints),
    buildOne("INBOUND", inCoords, inLen, params.destName, params.originName, `${params.destName} -> ${params.originName}`, params.inWaypoints),
  ];
}

async function importTransjakartaGtfs(fetchedAt) {
  console.log("[1/4] Fetching Transjakarta Official GTFS...");
  const res = await fetch(GTFS_TJ_URL, { headers: { "User-Agent": "AngGo-Jabodetabek/1.0" }, signal: AbortSignal.timeout(40000) });
  if (!res.ok) throw new Error(`GTFS HTTP ${res.status}`);
  const zip = new AdmZip(Buffer.from(await res.arrayBuffer()));
  const read = (n) => parseCsv(zip.getEntry(n).getData().toString("utf8"));

  const routes = read("routes.txt").filter((r) => r.route_id.startsWith("JAK."));
  const trips = read("trips.txt");
  const shapes = read("shapes.txt");
  const freqs = read("frequencies.txt");
  const stopsMap = new Map(read("stops.txt").map((s) => [s.stop_id, s.stop_name?.trim() || s.stop_id]));

  const freqByTrip = new Map();
  for (const f of freqs) {
    const arr = freqByTrip.get(f.trip_id) ?? [];
    arr.push(f);
    freqByTrip.set(f.trip_id, arr);
  }

  const shapesMap = new Map();
  for (const s of shapes) {
    const arr = shapesMap.get(s.shape_id) ?? [];
    arr.push({ seq: Number(s.shape_pt_sequence), pt: [Number(s.shape_pt_lon), Number(s.shape_pt_lat)] });
    shapesMap.set(s.shape_id, arr);
  }

  const results = [];
  const excluded = [];
  let idx = 0;

  for (const r of routes) {
    idx += 1;
    const rTrips = trips.filter((t) => t.route_id === r.route_id && t.shape_id);
    const shapeIds = [...new Set(rTrips.map((t) => t.shape_id))];
    if (shapeIds.length === 0) {
      excluded.push({ code: r.route_id, region: "DKI Jakarta", reason: "Shape GTFS kosong" });
      continue;
    }

    const dir0Trip = rTrips.find((t) => t.direction_id === "0") ?? rTrips[0];
    const dir1Trip = rTrips.find((t) => t.direction_id === "1" && t.shape_id !== dir0Trip.shape_id)
      ?? rTrips.find((t) => t.shape_id !== dir0Trip.shape_id);

    const getCoords = (sid) => (shapesMap.get(sid) ?? []).sort((a, b) => a.seq - b.seq).map((p) => p.pt);
    let outCoords = getCoords(dir0Trip.shape_id);
    let inCoords = dir1Trip ? getCoords(dir1Trip.shape_id) : null;
    let isLoop = false;
    if (!inCoords || inCoords.length < 15) {
      isLoop = true;
      [outCoords, inCoords] = splitLoopAtFarthest(outCoords, null);
    }

    const parts = r.route_long_name.split(" - ");
    const origName = (parts[0] ?? r.route_long_name).trim();
    const destName = (parts.slice(1).join(" - ") || r.route_long_name).trim();
    const fRows = rTrips.flatMap((t) => freqByTrip.get(t.trip_id) ?? []);
    const starts = fRows.map((f) => f.start_time.slice(0, 5)).sort();
    const ends = fRows.map((f) => f.end_time.slice(0, 5)).sort();

    results.push(
      ...makeDirectionalPair(
        {
          code: r.route_id,
          name: r.route_long_name.trim(),
          explicitRegionSlug: "dki-jakarta",
          fleetCategory: "PEMERINTAH",
          operator: "PT Transportasi Jakarta (Mikrotrans)",
          fleetColorName: "Biru Muda – Putih (Mikrotrans)",
          color: CURATED_PALETTE[idx % CURATED_PALETTE.length],
          originName: origName,
          destName,
          outboundCoords: outCoords,
          inboundCoords: inCoords,
          isLoop,
          operatingHours: {
            openWib: starts[0] || "05:00",
            closeWib: ends[ends.length - 1] || "22:00",
            timezone: "Asia/Jakarta",
            isEstimated: starts.length === 0,
          },
          fareIdr: 0,
          fareType: "official",
          fareNote: "Gratis (Tarif resmi Mikrotrans JakLingko Rp 0)",
          source: "GTFS Resmi PT Transportasi Jakarta",
          sourceUrl: GTFS_TJ_URL,
          fetchedAt,
          license: "Data Terbuka GTFS PT Transportasi Jakarta",
          vehicleCount: 8,
        },
        100 + idx * 10
      )
    );
  }
  void stopsMap;
  console.log(`  -> GTFS Mikrotrans imported: ${results.length / 2} corridors`);
  return { routes: results, excluded };
}

async function importOsmJabodetabek(fetchedAt) {
  console.log("[2/4] Fetching OSM Overpass angkot/share_taxi relations...");
  const q = `[out:json][timeout:45];
(
  relation["type"="route"]["route"="share_taxi"](${STRICT_BOUNDS.minLat},${STRICT_BOUNDS.minLng},${STRICT_BOUNDS.maxLat},${STRICT_BOUNDS.maxLng});
  relation["type"="route"]["route"="minibus"](${STRICT_BOUNDS.minLat},${STRICT_BOUNDS.minLng},${STRICT_BOUNDS.maxLat},${STRICT_BOUNDS.maxLng});
  relation["type"="route"]["route"="bus"](${STRICT_BOUNDS.minLat},${STRICT_BOUNDS.minLng},${STRICT_BOUNDS.maxLat},${STRICT_BOUNDS.maxLng});
);
out body;>;out skel qt;`;

  let payload = null;
  for (const url of OVERPASS_URLS) {
    try {
      const r = await fetch(url, {
        method: "POST",
        body: "data=" + encodeURIComponent(q),
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "AngGo-Jabodetabek/1.0" },
        signal: AbortSignal.timeout(50000),
      });
      const txt = await r.text();
      if (r.ok && txt.trim().startsWith("{")) { payload = JSON.parse(txt); break; }
    } catch { /* try next endpoint */ }
  }
  if (!payload) return { routes: [], excluded: [{ region: "Bodetabek (OSM)", reason: "Overpass timeout/502" }] };

  const nodes = new Map();
  const ways = new Map();
  const rels = [];
  for (const el of payload.elements) {
    if (el.type === "node") nodes.set(el.id, [el.lon, el.lat]);
    else if (el.type === "way") ways.set(el.id, el.nodes);
    else if (el.type === "relation") rels.push(el);
  }

  const results = [];
  const excluded = [];
  const grouped = new Map();
  let seed = 2000;

  for (const rel of rels) {
    const t = rel.tags || {};
    const blob = `${t.ref || ""} ${t.name || ""} ${t.network || ""} ${t.operator || ""}`;
    if (/transjakarta|busway|mikrotrans|jak\.|damri|akap|transjabodetabek|jr connex|royaltrans|trans tangerang|biskita|trans pakuan|trans patriot|trans bekasi|trans wibawa|bsd link|sutera loop|bis kuning|mayasari|ppd|sinar jaya|agra mas|primajasa|pahala|summarecon|ciputra|lippo|pik|angke/i.test(blob)) {
      continue;
    }
    if (EXTERNAL_KEYWORDS.test(blob)) {
      excluded.push({ code: t.ref || `osm-${rel.id}`, name: t.name || "-", reason: "Trayek di luar wilayah Jabodetabek" });
      continue;
    }
    const isAngkot =
      t.route === "share_taxi" ||
      t.route === "minibus" ||
      /angkot|mikro|kwk|koasi|angkutan kota bogor|angkutan kabupaten bogor|angkutan tangerang|koperasi/i.test(blob) ||
      /kabupaten bogor|tangerang selatan/i.test(t.operator || "");
    if (!isAngkot) continue;
    if (/malam/i.test(t.name || "")) continue; // avoid night-only duplicate of K02A

    const wayArrays = [];
    for (const m of rel.members || []) {
      if (m.type !== "way") continue;
      const wPts = (ways.get(m.ref) || []).map((nid) => nodes.get(nid)).filter(Boolean);
      if (wPts.length >= 2) wayArrays.push(wPts);
    }
    const chained = chainOsmWays(wayArrays);
    if (!passesStrictJabodetabek(chained, blob)) {
      excluded.push({ code: t.ref || `osm-${rel.id}`, name: t.name || "-", reason: "Geometri tidak lengkap atau melewati luar Jabodetabek" });
      continue;
    }

    // Extract normalized route code
    let code = (t.ref || "").trim();
    if (!code) {
      const m = (t.name || "").match(/(?:Angkot\s+)?([A-Z]?\d{1,3}[A-Z]?)/i);
      code = m ? m[1].toUpperCase() : `OSM-${rel.id}`;
    }
    if (code === "02A" && /K02A/i.test(t.name || "")) code = "K02A";
    if (code === "10A" && /D10A/i.test(t.name || "")) code = "D10A";
    if (code === "D20 Cicangkal") code = "D20";
    if (code === "106 Lebak Bulus") code = "106";
    if (/^\d{1,2}$/.test(code) && /33|17/.test(code) && chained[0][0] > 107.09) {
      code = `K${code.padStart(2, "0")}`;
    }
    // Check rel coords primary region using actual geometry when ref/network is ambiguous
    const netGroup = /kota bogor/i.test(t.network || "") ? "kota-bogor"
      : /kabupaten bogor/i.test((t.network || "") + (t.operator || "")) ? "kab-bogor"
      : /trans depok|d10a|\b37\b/i.test(blob) ? "kota-depok"
      : /tangerang selatan|C05|C09|D16A|D20/i.test(code + blob) ? "kota-tangerang-selatan"
      : /U02|S14/i.test(code + blob) ? "dki-jakarta"
      : /A03$|A04|E03|E06|E10|E12|F03/i.test(code) ? "kab-tangerang"
      : /tangerang/i.test(blob) ? "kota-tangerang"
      : chained[0][0] >= 107.03 ? "kab-bekasi"
      : chained[0][1] < -6.54 ? "kota-bogor" : "kota-bekasi";

    const key = `${netGroup}::${code}`;
    const list = grouped.get(key) ?? [];
    list.push({ rel, t, code, chained, netGroup });
    grouped.set(key, list);
  }

  for (const [, items] of grouped.entries()) {
    seed += 10;
    const first = items[0];
    const second = items[1];
    const t = first.t;
    const isGovDepok = /trans depok/i.test(t.network || "");
    const rawHex = t.colour && /^#[0-9a-f]{6}$/i.test(t.colour) ? t.colour.toLowerCase() : null;
    const isTooLightHex = rawHex === "#ffffff" || rawHex === "#f5f5f5";
    const color =
      rawHex && !isTooLightHex ? t.colour :
      first.netGroup === "kota-bogor" ? "#15803D" :
      first.netGroup === "kab-bogor" ? "#1D4ED8" :
      isGovDepok ? "#D14338" :
      first.netGroup === "kota-tangerang-selatan" ? "#0369A1" :
      first.netGroup.includes("bekasi") ? "#0F766E" : "#0284C7";
    const fleetColorName =
      first.netGroup === "kota-bogor" ? "Hijau (Angkot Kota Bogor)" :
      first.netGroup === "kab-bogor" ? "Biru Telur Asin / Hijau (Angkot Kab. Bogor)" :
      isGovDepok ? "Merah Putih (Mikro Trans Depok)" :
      rawHex === "#be0909" ? "Merah-Putih" :
      rawHex === "#ffffff" ? "Putih (Strip Biru)" : "Biru Muda / Angkot Reguler";

    const rawLabel = t.name || `Angkot ${first.code}`;
    const cleanName = (/^\d{1,2}$/.test(rawLabel) ? `Angkot ${first.code}` : rawLabel).replace(/\s*\(arah.*?\)/i, "").trim();
    const parts = cleanName.split(/[-–→]|->|\|/).map((s) => s.trim()).filter(Boolean);
    const originName = (t.from || parts[parts.length >= 2 ? 0 : 0] || cleanName).slice(0, 48);
    const destName = (t.to || parts[parts.length - 1] || cleanName).slice(0, 48);

    results.push(
      ...makeDirectionalPair(
        {
          code: first.code,
          name: cleanName,
          explicitRegionSlug: first.netGroup,
          networkHint: `${t.network || ""} ${t.operator || ""}`,
          fleetCategory: isGovDepok ? "PEMERINTAH" : "SWASTA",
          operator: t.operator || t.network || "Koperasi Angkot Setempat",
          fleetColorName,
          color,
          originName,
          destName,
          outboundCoords: first.chained,
          inboundCoords: second ? second.chained : [...first.chained].reverse(),
          operatingHours: { openWib: "05:00", closeWib: "21:00", timezone: "Asia/Jakarta", isEstimated: true },
          fareIdr: isGovDepok ? 0 : 5000,
          fareType: "estimated",
          fareNote: isGovDepok ? "Perkiraan (Mikro Trans Depok)" : "Perkiraan tarif angkot Rp 5.000–7.000",
          source: "OpenStreetMap (Overpass API)",
          sourceUrl: `https://www.openstreetmap.org/relation/${first.rel.id}`,
          fetchedAt,
          license: "ODbL (© OpenStreetMap contributors)",
          vehicleCount: first.netGroup.startsWith("kab-") ? 5 : 7,
        },
        seed
      )
    );
  }
  console.log(`  -> OSM Jabodetabek imported: ${results.length / 2} corridors`);
  return { routes: results, excluded };
}

async function importBogorKabOfficial(fetchedAt, existingCodes) {
  console.log("[3/4] Fetching Official Pemkab Bogor GIS MapServer...");
  const results = [];
  const excluded = [];
  try {
    const res = await fetchRetry(BOGORKAB_GIS_URL);
    if (!res.ok) return { routes: [], excluded: [{ region: "Kabupaten Bogor", reason: `ArcGIS HTTP ${res.status}` }] };
    const data = await res.json();
    let seed = 4000;
    for (const f of data.features || []) {
      const attrs = f.attributes || {};
      const ket = String(attrs.Keterangan || "");
      if (!/angkot|tayek angkot/i.test(ket)) continue;
      const name = String(attrs.Nama || `Trayek Kab. Bogor ${attrs.FID}`).trim();
      const rawPaths = f.geometry?.paths || [];
      const coords = rawPaths.reduce((best, p) => (p.length > best.length ? p : best), []);
      if (!passesStrictJabodetabek(coords, name)) {
        excluded.push({ code: `KB-${attrs.FID}`, name, reason: "Melewati batas Jabodetabek (Cicurug/Sukabumi/Cianjur)" });
        continue;
      }
      const mCode = name.match(/(?:Trayek|Koridor|Kor)\s*([A-Z0-9.]+)/i);
      const code = mCode ? `KB-${mCode[1].toUpperCase()}` : `KB-${attrs.FID}`;
      if (existingCodes.has(`kab-bogor::${code.replace("KB-", "")}`) || existingCodes.has(`kab-bogor::${code}`)) continue;
      seed += 7;
      const parts = name.replace(/^(Trayek|Rute Kor|Koridor)\s*[0-9A-Za-z]+\s*/i, "").replace(/^\(|\)$/g, "").split(" - ");
      results.push(
        ...makeDirectionalPair(
          {
            code,
            name,
            explicitRegionSlug: "kab-bogor",
            fleetCategory: "SWASTA",
            operator: "Angkutan Perdesaan/Kota Kab. Bogor",
            fleetColorName: "Biru / Hijau Telur Asin (Kab. Bogor)",
            color: "#1D4ED8",
            originName: (parts[0] || name).trim().slice(0, 42),
            destName: (parts[parts.length - 1] || name).trim().slice(0, 42),
            outboundCoords: coords,
            operatingHours: { openWib: "05:00", closeWib: "20:00", timezone: "Asia/Jakarta", isEstimated: true },
            fareIdr: 5000,
            fareType: "estimated",
            fareNote: "Perkiraan tarif lokal Kab. Bogor Rp 5.000–8.000",
            source: "Geoportal Resmi Pemkab Bogor (ArcGIS REST)",
            sourceUrl: "https://geoportal.bogorkab.go.id/server/rest/services/Kabisa_Latest/tematik_sektoral_03092026/MapServer/22",
            fetchedAt,
            license: "Data Terbuka Geoportal Pemerintah Kabupaten Bogor",
            vehicleCount: 5,
          },
          seed
        )
      );
    }
  } catch (err) {
    excluded.push({ region: "Kabupaten Bogor", reason: err.message });
  }
  console.log(`  -> Pemkab Bogor GIS added: ${results.length / 2} corridors`);
  return { routes: results, excluded };
}

async function importBogorCityGtfsSupplement(fetchedAt, existingKotaBogorCodes) {
  console.log("[4/4] Fetching Kota Bogor Angkot GTFS supplement...");
  const results = [];
  try {
    const [rRes, sRes] = await Promise.all([
      fetchRetry(`${BOGOR_GTFS_BASE}/routes.txt`),
      fetchRetry(`${BOGOR_GTFS_BASE}/shapes.txt`),
    ]);
    if (!rRes.ok || !sRes.ok) return results;
    const routes = parseCsv(await rRes.text());
    const shapes = parseCsv(await sRes.text());
    const sMap = new Map();
    for (const row of shapes) {
      const arr = sMap.get(row.shape_id) ?? [];
      arr.push({ seq: Number(row.shape_pt_sequence), pt: [Number(row.shape_pt_lon), Number(row.shape_pt_lat)] });
      sMap.set(row.shape_id, arr);
    }
    let seed = 6000;
    for (const r of routes) {
      const norm = r.route_id.replace(/^AK-/, "").toUpperCase();
      if (existingKotaBogorCodes.has(norm) || existingKotaBogorCodes.has(r.route_id)) continue;
      const pts = (sMap.get(r.route_id) ?? []).sort((a, b) => a.seq - b.seq).map((p) => p.pt);
      if (pts.length < 10) continue;
      seed += 5;
      results.push(
        ...makeDirectionalPair(
          {
            code: norm,
            name: `Angkot Bogor ${norm}`,
            explicitRegionSlug: "kota-bogor",
            fleetCategory: "SWASTA",
            operator: "DLLAJ / Koperasi Angkot Kota Bogor",
            fleetColorName: "Hijau (Angkot Kota Bogor)",
            color: "#15803D",
            originName: `Terminal Awal ${norm}`,
            destName: `Tujuan Akhir ${norm}`,
            outboundCoords: pts,
            operatingHours: { openWib: "05:00", closeWib: "21:00", timezone: "Asia/Jakarta", isEstimated: true },
            fareIdr: 5000,
            fareType: "estimated",
            fareNote: "Perkiraan tarif Angkot Kota Bogor Rp 5.000",
            source: "Bogor Angkot GTFS (GitHub CC-BY-SA)",
            sourceUrl: "https://github.com/michielbdejong/bogor-angkot-gtfs",
            fetchedAt,
            license: "CC-BY-SA 3.0",
            vehicleCount: 7,
          },
          seed
        )
      );
    }
  } catch { /* Non-fatal supplement */ }
  console.log(`  -> Kota Bogor GTFS supplement added: ${results.length / 2} corridors`);
  return results;
}

const PENDING_GEOMETRY = [
  { code: "D01", name: "Terminal Depok - Depok I Dalam", region: "Kota Depok", fleetCategory: "SWASTA", fleetColorName: "Biru Muda", status: "pending_geometry", reason: "Trayek Perwal Depok terverifikasi; lintasan jalan di OSM belum lengkap.", sourceReference: "Peraturan Wali Kota Depok tentang Trayek Angkutan Kota" },
  { code: "D02", name: "Terminal Depok - Depok II Tengah/Timur", region: "Kota Depok", fleetCategory: "SWASTA", fleetColorName: "Biru Muda", status: "pending_geometry", reason: "Geometri terbuka jalan lingkungan Depok II belum tersedia di OSM/GTFS.", sourceReference: "Dishub Kota Depok" },
  { code: "D03", name: "Terminal Depok - Parung", region: "Kota Depok", fleetCategory: "SWASTA", fleetColorName: "Biru Muda", status: "pending_geometry", reason: "Relasi OSM resmi belum dipetakan penuh untuk D03 arah pergi-pulang.", sourceReference: "Dishub Kota Depok" },
  { code: "D04", name: "Terminal Depok - Kukusan (UI)", region: "Kota Depok", fleetCategory: "SWASTA", fleetColorName: "Biru Muda", status: "pending_geometry", reason: "Geometri track belum tersedia pada OSM Overpass.", sourceReference: "Dishub Kota Depok" },
  { code: "D11", name: "Terminal Depok - Pal / Kelapa Dua", region: "Kota Depok", fleetCategory: "SWASTA", fleetColorName: "Biru Muda", status: "pending_geometry", reason: "Lintasan jalan D11 belum memiliki relasi geometri terverifikasi di OSM.", sourceReference: "Dishub Kota Depok" },
  { code: "K01", name: "Perumnas III - Terminal Bekasi - Pulogadung", region: "Kota Bekasi", fleetCategory: "SWASTA", fleetColorName: "Biru KOASI", status: "pending_geometry", reason: "Relasi OSM K01 belum lengkap di sumber terbuka.", sourceReference: "Trayek KOASI Kota Bekasi" },
  { code: "K16", name: "Tambun - Cikarang", region: "Kabupaten Bekasi", fleetCategory: "SWASTA", fleetColorName: "Biru / Putih KOASI", status: "pending_geometry", reason: "Belum tersedia data shapefile/OSM publik Kab. Bekasi.", sourceReference: "Dishub Kabupaten Bekasi" },
  { code: "D08", name: "Ciputat - Jombang - Bintaro", region: "Kota Tangerang Selatan", fleetCategory: "SWASTA", fleetColorName: "Putih-Biru", status: "pending_geometry", reason: "Belum tersedia data track GTFS/OSM untuk D08 Tangsel.", sourceReference: "Dishub Kota Tangerang Selatan" },
  { code: "R03", name: "Serpong - Pasar Anyar Tangerang", region: "Kota Tangerang", fleetCategory: "SWASTA", fleetColorName: "Biru-Kuning", status: "pending_geometry", reason: "Belum tersedia relasi Overpass atau shapefile Dishub Tangerang.", sourceReference: "Dishub Kota Tangerang" },
  { code: "M01", name: "Terminal Senen - Kampung Melayu (Reguler)", region: "DKI Jakarta", fleetCategory: "SWASTA", fleetColorName: "Biru Telur Asin (Mikrolet)", status: "pending_geometry", reason: "Mikrolet reguler non-JakLingko tidak tercakup GTFS Transjakarta dan relasi OSM belum lengkap.", sourceReference: "Data Trayek Dishub DKI Jakarta" },
];

async function main() {
  const fetchedAt = new Date().toISOString();
  const [tj, osm] = await Promise.all([importTransjakartaGtfs(fetchedAt), importOsmJabodetabek(fetchedAt)]);

  const existingKeys = new Set();
  const existingKotaBogor = new Set();
  const existingKabBogor = new Set();
  for (const r of [...tj.routes, ...osm.routes]) {
    existingKeys.add(`${r.regionSlug}::${r.code}::${r.direction}`);
    if (r.regionSlug === "kota-bogor") existingKotaBogor.add(r.code.toUpperCase());
    if (r.regionSlug === "kab-bogor") existingKabBogor.add(`${r.regionSlug}::${r.code.toUpperCase()}`);
  }

  const [kabBogor, kotaBogorSup] = await Promise.all([
    importBogorKabOfficial(fetchedAt, existingKabBogor),
    importBogorCityGtfsSupplement(fetchedAt, existingKotaBogor),
  ]);

  const combined = [...tj.routes, ...osm.routes, ...kabBogor.routes, ...kotaBogorSup];
  const deduped = [];
  const seenStrict = new Set();
  for (const r of combined) {
    const k = `${r.regionSlug}::${r.code}::${r.direction}`;
    if (seenStrict.has(k)) continue;
    seenStrict.add(k);
    deduped.push(r);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const regionManifests = [];
  for (const reg of REGION_LIST) {
    const regRoutes = deduped.filter((r) => r.regionSlug === reg.slug);
    const outOnly = regRoutes.filter((r) => r.direction === "OUTBOUND");
    const file = `${reg.slug}.json`;
    fs.writeFileSync(path.join(OUT_DIR, file), JSON.stringify({ region: reg.label, slug: reg.slug, routes: regRoutes }, null, 2));
    regionManifests.push({
      slug: reg.slug,
      region: reg.label,
      file,
      corridorCount: outOnly.length,
      directionalRouteCount: regRoutes.length,
      pemerintahCount: outOnly.filter((r) => r.fleetCategory === "PEMERINTAH").length,
      swastaCount: outOnly.filter((r) => r.fleetCategory !== "PEMERINTAH").length,
      crossBorderCount: outOnly.filter((r) => r.isCrossBorder).length,
    });
  }

  const allExcluded = [...tj.excluded, ...osm.excluded, ...kabBogor.excluded];
  const manifest = {
    generatedAt: fetchedAt,
    totalCorridors: deduped.filter((r) => r.direction === "OUTBOUND").length,
    totalDirectionalRoutes: deduped.length,
    regions: regionManifests,
    excludedCount: allExcluded.length,
    pendingGeometryCount: PENDING_GEOMETRY.length,
    excluded: allExcluded,
  };
  fs.writeFileSync(path.join(OUT_DIR, "manifest.json"), JSON.stringify(manifest, null, 2));
  fs.writeFileSync(path.join(OUT_DIR, "pending-geometry.json"), JSON.stringify({ routes: PENDING_GEOMETRY }, null, 2));

  console.log("\n=== JABODETABEK IMPORT SUMMARY ===");
  for (const m of regionManifests) {
    console.log(
      `${m.region.padEnd(24)} | total=${String(m.corridorCount).padStart(3)} | gov=${String(m.pemerintahCount).padStart(3)} | swasta=${String(m.swastaCount).padStart(3)} | cross=${m.crossBorderCount}`
    );
  }
  console.log(`TOTAL: ${manifest.totalCorridors} corridors (${manifest.totalDirectionalRoutes} directional), pending=${PENDING_GEOMETRY.length}, excluded=${allExcluded.length}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
