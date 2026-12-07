export type Coordinate = readonly [number, number];

export interface LatLng {
  lat: number;
  lng: number;
  label?: string;
}

export type RouteDirection = "OUTBOUND" | "INBOUND";
export type PositionSource = "SIMULATION" | "GPS";
export type RouteOperatingStatus = "BEROPERASI" | "BELUM_BEROPERASI" | "SUDAH_BERHENTI";
export type FareType = "official" | "estimated" | "unavailable";
export type FleetCategory = "PEMERINTAH" | "SWASTA";
export type JabodetabekRegion =
  | "DKI Jakarta"
  | "Kota Bogor"
  | "Kabupaten Bogor"
  | "Kota Depok"
  | "Kota Tangerang"
  | "Kabupaten Tangerang"
  | "Kota Tangerang Selatan"
  | "Kota Bekasi"
  | "Kabupaten Bekasi";

export interface OperatingHoursInfo {
  openWib: string;
  closeWib: string;
  timezone: string;
  isEstimated: boolean;
}

export interface WaypointData {
  id: string;
  sequence: number;
  name: string;
  lat: number;
  lng: number;
  distanceAlongM: number;
  isTransferHub: boolean;
}

export interface VehicleSeedData {
  id: string;
  code: string;
  plateNumber: string;
  corridorCode?: string;
  fleetSlotIndex?: number;
  initialOffsetM: number;
  phaseFrac?: number;
  speedMps: number;
  dwellSec?: number;
}

export interface RouteData {
  id: string;
  code: string;
  name: string;
  area: string;
  region?: string;
  regionSlug?: string;
  secondaryRegions?: JabodetabekRegion[];
  isCrossBorder?: boolean;
  fleetCategory?: FleetCategory;
  operator?: string;
  fleetColorName?: string;
  color?: string;
  direction: RouteDirection;
  pairRouteId?: string;
  isLoop?: boolean;
  directionLabel: string;
  originName: string;
  destName: string;
  operatingHours?: OperatingHoursInfo;
  fareIdr: number;
  fareType?: FareType;
  fareNote?: string;
  source?: string;
  sourceUrl?: string;
  fetchedAt?: string;
  license?: string;
  totalLengthM: number;
  polyline: Coordinate[];
  waypoints: WaypointData[];
  vehicles: VehicleSeedData[];
}

export interface PendingGeometryRoute {
  code: string;
  name: string;
  region: JabodetabekRegion;
  fleetCategory: FleetCategory;
  fleetColorName: string;
  status: "pending_geometry";
  reason: string;
  sourceReference: string;
}

export interface RegionManifestEntry {
  slug: string;
  region: JabodetabekRegion;
  file: string;
  corridorCount: number;
  directionalRouteCount: number;
  pemerintahCount: number;
  swastaCount: number;
  crossBorderCount: number;
}

export interface RegionsManifest {
  generatedAt: string;
  totalCorridors: number;
  totalDirectionalRoutes: number;
  regions: RegionManifestEntry[];
  excludedCount: number;
  pendingGeometryCount: number;
}

export interface ExcludedRouteNote {
  area: string;
  reason: string;
}

export interface VehicleSnapshot {
  id: string;
  routeId: string;
  routeCode: string;
  corridorColor?: string;
  fleetSlotIndex?: number;
  directionLabel: string;
  code: string;
  plateNumber: string;
  lat: number;
  lng: number;
  heading: number;
  speedMps: number;
  distanceAlongM: number;
  cyclePosM?: number;
  phase?: "OUTBOUND_DRIVE" | "TERMINAL_B_DWELL" | "INBOUND_DRIVE" | "TERMINAL_A_DWELL";
  operationalAlpha?: number;
  source: PositionSource;
  recordedAt: string;
}

export interface SnapResult {
  point: Coordinate;
  lat: number;
  lng: number;
  distanceToRouteM: number;
  distanceAlongRouteM: number;
  segmentIndex: number;
  bearing: number;
}

export interface NearestVehicleInfo {
  vehicle: VehicleSnapshot;
  distanceAlongPolylineM: number;
  etaSeconds: number;
  etaMinutes: number;
}

export interface WalkSegment {
  from: LatLng;
  to: LatLng;
  distanceM: number;
  durationSeconds: number;
  geometry: Coordinate[];
  isFallback: boolean;
}

export interface LegFareInfo {
  routeCode: string;
  fareType: FareType;
  minIdr: number;
  maxIdr: number;
  label: string;
}

export interface RouteLeg {
  routeId: string;
  routeCode: string;
  routeName: string;
  routeColor?: string;
  direction: RouteDirection;
  directionLabel: string;
  boardingPoint: LatLng;
  boardingStopName: string;
  boardingDistanceAlongM: number;
  alightingPoint: LatLng;
  alightingStopName: string;
  alightingDistanceAlongM: number;
  rideDistanceM: number;
  rideDurationSeconds: number;
  legGeometry: Coordinate[];
  fullRouteGeometry: Coordinate[];
  nearestVehicle: NearestVehicleInfo | null;
  fare?: LegFareInfo;
}

export interface TransferPointInfo {
  name: string;
  lat: number;
  lng: number;
  distanceBetweenRoutesM: number;
  firstRouteAlightAlongM: number;
  secondRouteBoardAlongM: number;
}

export interface MatchedItinerary {
  id: string;
  kind: "DIRECT" | "TRANSFER";
  legs: RouteLeg[];
  transferCount?: number;
  walkToBoardDistanceM: number;
  walkToBoardDurationSeconds: number;
  needsWalkingToBoard: boolean;
  walkToBoard: WalkSegment | null;
  walkFromAlightDistanceM: number;
  transfer: TransferPointInfo | null;
  transfers?: TransferPointInfo[];
  totalFareLabel?: string;
  fareIsEstimated?: boolean;
  totalEstimatedSeconds: number;
  totalEstimatedMinutes: number;
  steps: string[];
}

export interface NearestBoardingSuggestion {
  routeCode: string;
  routeName: string;
  stopName: string;
  lat: number;
  lng: number;
  distanceM: number;
}

export interface GeocodeResult {
  id: string;
  label: string;
  subtitle: string;
  lat: number;
  lng: number;
  source: "landmark" | "photon" | "nominatim";
}

export interface TransitAlertState {
  shouldAlert: boolean;
  distanceM: number;
  transferStopName: string;
  nextRouteCode: string;
  nextDirectionLabel: string;
}

export type PickupStatus =
  | "MENUNGGU_DI_JALUR"
  | "MENUJU_TITIK_JEMPUT"
  | "SUDAH_NAIK"
  | "DI_PERJALANAN"
  | "TERTINGGAL"
  | "CARI_ULANG"
  | "SELESAI"
  | "BATAL";

export interface PassengerSample {
  lat: number;
  lng: number;
  accuracyM: number;
  speedMps: number;
  heading: number;
  timestampMs: number;
}

export type VirtualPassengerBehavior = "IDLE" | "WALK_TO_PICKUP" | "BOARD_NEXT" | "MANUAL";

export interface PickupTimingComparison {
  angkotEtaMin: number;
  walkEtaMin: number;
  tone: "ok" | "warn" | "late";
  text: string;
}

export interface PickupNotification {
  id: string;
  kind: "early" | "boarded" | "alight_soon" | "alight_now" | "missed" | "retrying" | "arrived" | "wrong_route";
  title: string;
  message: string;
  vibrate?: boolean;
}

export interface WrongRouteCandidate {
  routeId: string;
  routeCode: string;
  vehicleId: string;
  directionLabel: string;
}

export interface PickupSessionState {
  status: PickupStatus;
  itinerary: MatchedItinerary;
  activeLegIndex: number;
  trackedVehicleId: string | null;
  trackedVehicle: VehicleSnapshot | null;
  etaSeconds: number | null;
  nextEtaSeconds: number | null;
  distanceToVehicleM: number | null;
  distancePassengerToPickupM: number;
  walkToPickupSeconds: number;
  distanceToAlightM: number;
  etaToAlightSeconds: number | null;
  approachGeometry: Coordinate[];
  comingFromCompass: string;
  towardsLabel: string;
  timingComparison: PickupTimingComparison;
  boardingOverlapSec: number;
  atStopDwellSec: number;
  missedGraceSec: number;
  consecutiveMissedCount: number;
  awaitingManualChoiceAfterMiss: boolean;
  replanOptions: MatchedItinerary[];
  poorGpsAccuracy: boolean;
  outsideOperatingHours: boolean;
  nextOpenTimeWib: string;
  wrongRouteCandidate: WrongRouteCandidate | null;
  notifications: PickupNotification[];
}
