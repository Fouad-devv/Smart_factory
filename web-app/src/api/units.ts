import { apiClient } from './client';
import type { ColdUnit, Reading, Prediction } from '../types';

export async function fetchUnits(): Promise<ColdUnit[]> {
  const { data } = await apiClient.get('/api/v1/units');
  return Array.isArray(data) ? data : (data?.content ?? []);
}

export async function fetchUnit(id: number | string): Promise<ColdUnit> {
  const { data } = await apiClient.get<ColdUnit>(`/api/v1/units/${id}`);
  return data;
}

export async function fetchReadings(
  unitId: number | string,
  since?: string,
  limit = 200
): Promise<Reading[]> {
  const params: Record<string, string | number> = { unit_id: unitId, limit };
  if (since) params['since'] = since;
  const { data } = await apiClient.get<Reading[]>('/api/v1/readings', { params });
  return data;
}

export async function fetchPrediction(unitId: number | string): Promise<Prediction[]> {
  const { data } = await apiClient.get<Prediction[]>(`/api/v1/predictions/unit/${unitId}`);
  return data;
}
