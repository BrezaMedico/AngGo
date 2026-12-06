export type Coordinate = readonly [number, number]; // [lng, lat]

export interface LatLng {
  lat: number;
  lng: number;
  label?: string;
}

export type RouteDirection = "OUTBOUND" | "INBOUND";
export type PositionSource = "SIMULATION" | "GPS";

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
  initialOffsetM: number;
  speedMps: number;
}

export interface RouteData {
  id: string;
  code: string;
  name: string;
  area: string;
  direction: RouteDirection;
  directionLabel: string;
  originName: string;
  destName: string;
  fareIdr: number;
  totalLengthM: number;
  polyline: Coordinate[];
  waypoints: WaypointData[];
  vehicles: VehicleSeedData[];
}

export interface VehicleSnapshot {
  id: string;
  routeId: string;
  routeCode: string;
  directionLabel: string;
  code: string;
  plateNumber: string;
  lat: number;
  lng: number;
  heading: number;
  speedMps: number;
  distanceAlongM: number;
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

export interface RouteLeg {
  routeId: string;
  routeCode: string;
  routeName: string;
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
  walkToBoardDistanceM: number;
  walkToBoardDurationSeconds: number;
  needsWalkingToBoard: boolean;
  walkToBoard: WalkSegment | null;
  walkFromAlightDistanceM: number;
  transfer: TransferPointInfo | null;
  totalEstimatedSeconds: number;
  totalEstimatedMinutes: number;
  steps: string[];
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

