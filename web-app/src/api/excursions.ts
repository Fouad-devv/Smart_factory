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
    id:        String(raw.id ?? ''),
    unitId,
    unitCode,
    // Backend uses startTs/endTs (epoch seconds); also accept startedAt/endedAt variants.
    startedAt: raw.startedAt ?? raw.started_at ?? raw.startTs ?? raw.start_ts ?? null,
    endedAt:   raw.endedAt   ?? raw.ended_at   ?? raw.endTs   ?? raw.end_ts   ?? null,
    maxTemp:   raw.maxTemp   ?? raw.max_temp   ?? null,
    mkt:       raw.mkt ?? raw.meanKineticTemp ?? raw.mean_kinetic_temp ?? null,
    // Backend sends lowercase status — normalise to uppercase for UI config lookups.
    status:    ((raw.status ?? '') as string).toUpperCase() as 'OPEN' | 'ACK' | 'CLOSED',
    lotIds:    raw.lotIds ?? raw.lot_ids ?? raw.lots ?? [],
  };
}

export async function fetchExcursions(): Promise<Excursion[]> {
  const { data } = await apiClient.get('/api/v1/excursions');
  const list: unknown[] = Array.isArray(data) ? data : (data?.content ?? []);
  return list.map(normalize);
}
