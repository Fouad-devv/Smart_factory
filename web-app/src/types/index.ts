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
  ts: string;
  acknowledged: boolean;
  actionTaken: string | null;
}

export interface ReadingId {
  sensorId: number;
  ts: number;
}

export interface Reading {
  id: ReadingId;
  temperature: number;
  humidity: number;
}

export interface UnitSample {
  ts: number;
  temperature: number;
  humidity: number;
  validSensors: number;
}

export interface Prediction {
  id: number;
  unitId: number;
  predictedAt: string;
  horizon: number;
  predictedTemp: number;
  confidence: number;
}

export interface Excursion {
  id: string;
  unitId: string;
  unitCode: string | null;
  startedAt: string | number | null;
  endedAt: string | number | null;
  maxTemp: number | null;
  status: 'OPEN' | 'CLOSED' | 'ACKNOWLEDGED';
  actionTaken: string | null;
}

export interface Lot {
  id: number;
  name: string;
  productName: string;
  locationName: string;
  qualityStatus: 'ok' | 'in_review' | 'released' | 'rejected';
  expirationDate: string | null;
  excursionCount: number;
  shelfLifeLostH: number;
}

export interface LotStats {
  total: number;
  quarantined: number;
  released: number;
  rejected: number;
}

export type UserRole = 'ADMIN' | 'QUALITY_MANAGER' | 'OPERATOR' | 'DRIVER' | 'MANAGER';
