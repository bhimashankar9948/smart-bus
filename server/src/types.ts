export const ROLES = ['STUDENT', 'DRIVER', 'CONDUCTOR', 'TRANSIT_AUTHORITY', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const DATA_SOURCES = [
  'SIMULATED_DATA',
  'SIMULATED_TELEMETRY',
  'HISTORICAL_PREDICTED',
  'DRIVER_REPORTED',
  'PASSENGER_CROWDSOURCED',
] as const;
export type DataSource = (typeof DATA_SOURCES)[number];

export const DATA_SOURCE_LABEL: Record<DataSource, string> = {
  SIMULATED_DATA: '[SIMULATED DATA]',
  SIMULATED_TELEMETRY: '[SIMULATED TELEMETRY]',
  HISTORICAL_PREDICTED: '[HISTORICAL_PREDICTED]',
  DRIVER_REPORTED: '[DRIVER REPORTED]',
  PASSENGER_CROWDSOURCED: '[PASSENGER CROWDSOURCED]',
};

export const INCIDENT_TIERS = ['UNVERIFIED', 'COMMUNITY_CORROBORATED', 'OFFICIAL_CONFIRMED'] as const;
export type IncidentTier = (typeof INCIDENT_TIERS)[number];

export const INCIDENT_TYPES = ['BREAKDOWN', 'ACCIDENT', 'DELAY', 'OVERCROWDING', 'SAFETY', 'OTHER'] as const;
export type IncidentType = (typeof INCIDENT_TYPES)[number];

export const REVIEW_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export interface LatLng {
  lat: number;
  lng: number;
}

export interface StopDef extends LatLng {
  id: string;
  name: string;
}

export interface RouteDef {
  id: string;
  code: string;
  name: string;
  color: string;
  stops: StopDef[];
}

export interface BusDef {
  id: string;
  plate: string;
  routeId: string;
  hasAC: boolean;
  seatCapacity: number;
  standingCapacity: number;
  baseSpeedKmh: number;
  occupancyBias: number;
}

export interface Demographics {
  womenPct: number;
  studentPct: number;
  source: DataSource;
  note: string;
}

export interface BusSnapshot {
  busId: string;
  plate: string;
  routeId: string;
  lat: number;
  lng: number;
  headingDeg: number;
  speedKmh: number;
  nextStopId: string | null;
  nextStopName: string | null;
  occupancyPct: number;
  occupancySource: DataSource;
  crowdSampleSize: number;
  crowdConfidence: number;
  seatsAvailable: number;
  standingSpace: number;
  seatCapacity: number;
  standingCapacity: number;
  hasAC: boolean;
  demographics: Demographics | null;
  telemetrySource: DataSource;
  ts: number;
}

export interface BusOption {
  busId: string;
  plate: string;
  etaSec: number;
  occupancyPct: number;
  seatsAvailable: number;
  standingSpace: number;
  hasAC: boolean;
  comfortScore: number;
  crowdConfidence: number;
  occupancySource: DataSource;
}

export type RecommendationDecision = 'TAKE_CURRENT_BUS' | 'WAIT_FOR_NEXT_BUS';
