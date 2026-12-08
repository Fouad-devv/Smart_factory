import axios from 'axios';
import Constants from 'expo-constants';
import { loadAccessToken, loadRefreshToken, refreshAccessToken, getDiscovery } from '../auth/keycloak';
import type { Alert, ColdUnit, Excursion, Lot, Prediction, Site, UnitSample, UserRole } from '../types';

const BASE_URL = (Constants.expoConfig!.extra as any).apiBaseUrl as string;

const api = axios.create({ baseURL: BASE_URL, timeout: 10_000 });

// ── JWT injection + silent refresh on 401 ─────────────────────

// Single in-flight refresh promise — prevents concurrent 401s from each
// independently calling refreshAccessToken and invalidating each other's
// refresh token (Keycloak rotates refresh tokens on each use).
let pendingRefresh: Promise<{ accessToken: string; refreshToken: string; idToken: string }> | null = null;

api.interceptors.request.use(async config => {
  const token = await loadAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  r => r,
  async error => {
    if (error.response?.status === 401 && !error.config._retry) {
      error.config._retry = true;
      try {
        const rt = await loadRefreshToken();
        if (!rt) return Promise.reject(error);
        if (!pendingRefresh) {
          const discovery = await getDiscovery();
          pendingRefresh = refreshAccessToken(rt, discovery).finally(() => {
            pendingRefresh = null;
          });
        }
        const tokens = await pendingRefresh;
        error.config.headers.Authorization = `Bearer ${tokens.accessToken}`;
        return api.request(error.config);
      } catch (refreshErr) {
        console.error('[API] Token refresh failed:', refreshErr);
      }
    }
    return Promise.reject(error);
  }
);

export interface NewUser {
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  role: UserRole;
  assignedUnits: string[];
}

export async function createUser(user: NewUser): Promise<void> {
  await api.post('/api/v1/admin/users', user);
}

// ── Cold Units ────────────────────────────────────────────────

interface UnitAssignee {
  id: string;
  username: string;
  role: UserRole;
  enabled: boolean;
  assignedUnits: string[];
}

interface NewUnit {
  name: string;
  unitCode: string;
  unitType: string;
  siteId: number;
  targetTemp: number;
  assigneeIds: string[];
}

export const adminUnitsApi = {
  sites: (): Promise<Site[]> => api.get('/api/v1/admin/units/sites').then(r => r.data),
  users: (): Promise<UnitAssignee[]> => api.get('/api/v1/admin/users').then(r => r.data),
  create: (unit: NewUnit): Promise<{ unitCode: string; assignmentsSynced: boolean }> =>
    api.post('/api/v1/admin/units', unit).then(r => r.data),
  activate: (id: number): Promise<{ sensorCode: string }> =>
    api.post(`/api/v1/admin/units/${id}/activate`).then(r => r.data),
  remove: async (id: number): Promise<void> => { await api.delete(`/api/v1/admin/units/${id}`); },
};

export const unitsApi = {
  list: (): Promise<ColdUnit[]> =>
    api.get('/api/v1/units').then(r => r.data),

  get: (id: string): Promise<ColdUnit> =>
    api.get(`/api/v1/units/${id}`).then(r => r.data),

  sensors: (id: number): Promise<{ sensorCode: string; simulatorManaged: boolean; lastEvent: string | null }[]> =>
    api.get(`/api/v1/units/${id}/sensors`).then(r => r.data),

  readings: (unitId: string | number, hours = 6): Promise<UnitSample[]> => {
    const since = new Date(Date.now() - hours * 3_600_000).toISOString();
    return api.get(`/api/v1/units/${unitId}/samples`, { params: { limit: 5000, since } }).then(r => r.data);
  },

  predictions: (unitId: string): Promise<Prediction[]> =>
    api.get(`/api/v1/predictions/unit/${unitId}`).then(r => r.data),
};

// ── Alerts ────────────────────────────────────────────────────

export const alertsApi = {
  list: (tab?: 'OPEN' | 'ACK'): Promise<Alert[]> =>
    api.get('/api/v1/alerts', {
      params: tab === 'ACK' ? { acknowledged: true } : { acknowledged: false },
    }).then(r => Array.isArray(r.data) ? r.data : (r.data?.content ?? [])),

  acknowledge: (alertId: string, actionTaken: string): Promise<void> =>
    api.post(`/api/v1/alerts/${alertId}/acknowledge`, { actionTaken }).then(() => {}),
};

// ── Excursions ────────────────────────────────────────────────

export const excursionsApi = {
  list: (): Promise<Excursion[]> =>
    api.get('/api/v1/excursions').then(r => r.data),

  get: (id: string): Promise<Excursion> =>
    api.get(`/api/v1/excursions/${id}`).then(r => r.data),
};

// ── Lots ──────────────────────────────────────────────────────

export const lotsApi = {
  getByBarcode: (barcode: string): Promise<Lot> =>
    api.get(`/api/v1/lots/by-barcode/${encodeURIComponent(barcode)}`).then(r => r.data),

  applyQualityDecision: (lotId: number, decision: 'released' | 'rejected', comment: string) =>
    api.post('/api/v1/quality/decision', { lot_id: lotId, decision, comment }).then(() => {}),
};

// ── Push token registration ───────────────────────────────────

export const pushApi = {
  registerToken: (token: string): Promise<void> =>
    api.post('/api/v1/alerts/push-tokens', { token }).then(() => {}),
};

// ── Raw axios instance (for services that need direct access) ─

export { api as rawApi };
