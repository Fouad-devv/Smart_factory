// ── Domain types aligned with the cahier des charges ──────────

export type UnitType = 'ROOM' | 'TRUCK';

export type UnitStatus = 'COMPLIANT' | 'AT_RISK' | 'EXCURSION' | 'OFFLINE';

export interface ColdUnit {
  id: string;
  code: string;
  type: UnitType;
  siteCode: string;
  siteName: string;
  status: UnitStatus;
  lastTemperature: number | null;
  lastHumidity: number | null;
  doorOpen: boolean;
  lastReadingAt: string | null;
  thresholdMin: number;
  thresholdMax: number;
  aiRiskScore: number;        // 0–1 breach probability from AI service
  predictedTemp30min: number | null;
}

export type AlertType = 'THRESHOLD' | 'PREDICTIVE' | 'OFFLINE' | 'ANOMALY';
export type AlertSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type AlertStatus = 'OPEN' | 'ACKNOWLEDGED' | 'CLOSED';

export interface Alert {
  id: string;
  unitId: string;
  unitCode: string;
  type: AlertType;
  severity: AlertSeverity;
  status: AlertStatus;
  message: string;
  createdAt: string;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  actionTaken: string | null;
}

export interface Reading {
  ts: string;
  temperature: number;
  humidity: number;
  doorOpen: boolean;
}

export interface Prediction {
  unitId: string;
  horizonMin: 15 | 30 | 60;
  predictedTemp: number;
  breachProbability: number;
  etaBreach: string | null;
  modelVersion: string;
  ts: string;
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

export interface AuthUser {
  sub: string;
  preferred_username: string;
  email: string;
  roles: UserRole[];
  assigned_units: string[];
}
