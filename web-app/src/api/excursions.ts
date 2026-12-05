import { apiClient } from './client';
import type { Excursion } from '../types';

// Normalize backend shape: Spring Boot may return { unit: { id, unitCode } } instead of flat fields.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalize(raw: any): Excursion {
  const unit = raw.unit ?? {};
  return {
    ...raw,
    unitId: raw.unitId ?? unit.id ?? raw.id,
    unitCode: raw.unitCode ?? unit.unitCode ?? unit.code ?? null,
  };
}

export async function fetchExcursions(): Promise<Excursion[]> {
  const { data } = await apiClient.get('/api/v1/excursions');
  const list: unknown[] = Array.isArray(data) ? data : (data?.content ?? []);
  return list.map(normalize);
}
