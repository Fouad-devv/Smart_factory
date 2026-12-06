import { apiClient } from './client';
import type { Excursion } from '../types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalize(raw: any): Excursion {
  const unit = raw.unit ?? raw.coldUnit ?? {};
  const unitId = String(raw.unitId ?? raw.unit_id ?? unit.id ?? '');
  const unitCode =
    raw.unitCode ?? raw.unit_code ?? unit.unitCode ?? unit.code ??
    (unitId ? `Unit #${unitId}` : null);

  return {
    id:         String(raw.id ?? ''),
    unitId,
    unitCode,
    startedAt:  raw.startedAt ?? raw.started_at ?? raw.startTs ?? raw.start_ts ?? null,
    endedAt:    raw.endedAt   ?? raw.ended_at   ?? raw.endTs   ?? raw.end_ts   ?? null,
    maxTemp:    raw.maxTemp   ?? raw.max_temp   ?? null,
    status:     ((raw.status ?? '') as string).toUpperCase() as 'OPEN' | 'CLOSED' | 'ACKNOWLEDGED',
    actionTaken: raw.actionTaken ?? raw.action_taken ?? null,
  };
}

export async function fetchExcursions(): Promise<Excursion[]> {
  const { data } = await apiClient.get('/api/v1/excursions');
  const list: unknown[] = Array.isArray(data) ? data : (data?.content ?? []);
  return list.map(normalize);
}

export async function acknowledgeExcursion(id: string, actionTaken: string): Promise<Excursion> {
  const { data } = await apiClient.post(`/api/v1/excursions/${id}/acknowledge`, { actionTaken });
  return normalize(data);
}
