import axios from 'axios';
import Constants from 'expo-constants';
import { loadAccessToken, loadRefreshToken, refreshAccessToken, getDiscovery } from '../auth/keycloak';
import type { Alert, ColdUnit, Excursion, Lot, Prediction, Reading } from '../types';

const BASE_URL = (Constants.expoConfig!.extra as any).apiBaseUrl as string;

const api = axios.create({ baseURL: BASE_URL, timeout: 10_000 });

// ── JWT injection + silent refresh on 401 ─────────────────────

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
        const rt        = await loadRefreshToken();
        const discovery = await getDiscovery();
        if (rt) {
          const tokens = await refreshAccessToken(rt, discovery);
          error.config.headers.Authorization = `Bearer ${tokens.accessToken}`;
          return api.request(error.config);
        }
      } catch { /* refresh failed — fall through to rejection */ }
    }
    return Promise.reject(error);
  }
);

// ── Cold Units ────────────────────────────────────────────────

export const unitsApi = {
  list: (): Promise<ColdUnit[]> =>
    api.get('/api/v1/units').then(r => r.data),

  get: (id: string): Promise<ColdUnit> =>
    api.get(`/api/v1/units/${id}`).then(r => r.data),

  readings: (unitId: string, hours = 6): Promise<Reading[]> =>
    api.get(`/api/v1/readings/${unitId}`, { params: { hours } }).then(r => r.data),

  predictions: (unitId: string): Promise<Prediction[]> =>
    api.get(`/api/v1/predictions/${unitId}`).then(r => r.data),
};

// ── Alerts ────────────────────────────────────────────────────

export const alertsApi = {
  list: (status?: string): Promise<Alert[]> =>
    api.get('/api/v1/alerts', { params: { status } }).then(r => r.data),

  acknowledge: (alertId: string, actionTaken: string): Promise<void> =>
    api.patch(`/api/v1/alerts/${alertId}/acknowledge`, { actionTaken }).then(() => {}),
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
