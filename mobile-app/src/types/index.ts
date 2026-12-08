// ── Domain types aligned with the core-service API ─────────────

export type UnitType = 'refrigerator' | 'freezer' | 'room' | 'truck' | string;

export type UnitStatus = 'ok' | 'AT_RISK' | 'EXCURSION' | 'OFFLINE';

export interface Site {
  id: number;
  code: string;
  name: string;
  timezone: string;
}

export interface ColdUnit {
  id: number;
  unitCode: string;
  name: string;
  unitType: UnitType;
  targetTemp: number | null;
  minTemp?: number | null;
  maxTemp?: number | null;
  status: UnitStatus;
  site: Site;
}

export type AlertSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface Alert {
  id: number;
  unitId: number;
  unitCode: string | null;
  alertType: string;
  severity: AlertSeverity;
  message: string;
  ts: string;             // ISO-8601 from Jackson Instant serialization
  acknowledged: boolean;
  actionTaken: string | null;
}

export interface ReadingId {
  sensorId: number;
  ts: number; // Unix timestamp in seconds (float)
}

export interface Reading {
  id: ReadingId;
  temperature: number;
  humidity: number;
}

export interface UnitSample {
  ts: string | number;
  temperature: number;
  humidity: number;
  validSensors: number;
}

export interface Prediction {
  id: number;
  unitId: number;
  predictedAt: string;
  horizon: number;        // minutes
  predictedTemp: number;
  confidence: number;     // 0–1
}

export interface Excursion {
  id: string;
  unitId: string;
  unitCode: string;
  startedAt: string;
  endedAt: string | null;
  maxTemp: number;
  mkt: number | null;
  status: 'OPEN' | 'ACK' | 'CLOSED';
  lotIds: string[];
}

export interface Lot {
  id: number;
  name: string;
  productName: string;
  locationCode: string;
  expirationDate: string;
  qualityStatus: 'ok' | 'in_review' | 'released' | 'rejected';
  excursionCount: number;
}

export type UserRole = 'ADMIN' | 'QUALITY_MANAGER' | 'OPERATOR' | 'DRIVER' | 'MANAGER';

export const ROLE_LABEL: Record<UserRole, string> = {
  ADMIN:           'Administrator',
  QUALITY_MANAGER: 'Quality Manager',
  OPERATOR:        'Warehouse Operator',
  DRIVER:          'Driver',
  MANAGER:         'Director',
};

export interface AuthUser {
  sub: string;
  preferred_username: string;
  email: string;
  roles: UserRole[];
  assigned_units: string[];
}
