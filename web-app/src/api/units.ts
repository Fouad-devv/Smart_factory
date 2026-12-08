import { apiClient } from './client';
import type { ColdUnit, UnitSample, Prediction, Site } from '../types';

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
): Promise<UnitSample[]> {
  const params: Record<string, string | number> = { limit };
  if (since) params['since'] = since;
  const { data } = await apiClient.get<UnitSample[]>(`/api/v1/units/${unitId}/samples`, { params });
  return data;
}

export async function fetchPrediction(unitId: number | string): Promise<Prediction[]> {
  const { data } = await apiClient.get<Prediction[]>(`/api/v1/predictions/unit/${unitId}`);
  return data;
}

export async function fetchUnitSites(): Promise<Site[]> {
  const { data } = await apiClient.get<Site[]>('/api/v1/admin/units/sites');
  return data;
}

export interface NewUnit {
  unitCode: string;
  name: string;
  unitType: string;
  targetTemp: number;
  siteId: number;
  assigneeIds: string[];
}

export async function createUnit(unit: NewUnit) {
  const { data } = await apiClient.post<{ unitCode: string; assignmentsSynced: boolean }>('/api/v1/admin/units', unit);
  return data;
}

interface UnitSensor {
  sensorCode: string;
  simulatorManaged: boolean;
  lastEvent: string | null;
}

export async function fetchUnitSensors(id: number): Promise<UnitSensor[]> {
  const { data } = await apiClient.get<UnitSensor[]>(`/api/v1/units/${id}/sensors`);
  return data;
}

export async function activateUnit(id: number) {
  const { data } = await apiClient.post<{ sensorCode: string }>(`/api/v1/admin/units/${id}/activate`);
  return data;
}

export async function deleteUnit(id: number): Promise<void> {
  await apiClient.delete(`/api/v1/admin/units/${id}`);
}
