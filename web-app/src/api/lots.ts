import { apiClient } from './client';
import type { Lot, LotStats } from '../types';

/** Normalize raw Odoo lot record (many2one fields come as [id, name] arrays). */
function normalizeLot(raw: Record<string, unknown>): Lot {
  const productId = raw.product_id as [number, string] | false | null;
  const locationId = raw.location_id as [number, string] | false | null;
  const expRaw = raw.expiration_date as string | false | null;

  return {
    id: raw.id as number,
    name: raw.name as string,
    productName: Array.isArray(productId) ? productId[1] : '—',
    locationName: Array.isArray(locationId) ? locationId[1] : '—',
    qualityStatus: (raw.quality_status as Lot['qualityStatus']) ?? 'ok',
    expirationDate: expRaw && expRaw !== 'false' ? String(expRaw) : null,
    excursionCount: (raw.excursion_count as number) ?? 0,
    shelfLifeLostH: (raw.total_shelf_life_lost_h as number) ?? 0,
  };
}

/** Lots currently stored at a specific cold unit (from Odoo cache). */
export async function fetchLotsByUnit(unitId: number): Promise<Lot[]> {
  const { data } = await apiClient.get<Record<string, unknown>[]>(
    `/api/v1/units/${unitId}/lots`
  );
  return data.map(normalizeLot);
}

/** All lots from the Odoo cache, optionally filtered by quality status. */
export async function fetchLots(qualityStatus?: string): Promise<Lot[]> {
  const params = qualityStatus ? { quality_status: qualityStatus } : {};
  const { data } = await apiClient.get<Record<string, unknown>[]>('/api/v1/lots', { params });
  return data.map(normalizeLot);
}

/** Aggregate counts: total, quarantined, released, rejected. */
export async function fetchLotStats(): Promise<LotStats> {
  const { data } = await apiClient.get<LotStats>('/api/v1/lots/stats');
  return data;
}

export async function fetchLotByBarcode(code: string): Promise<Lot> {
  const { data } = await apiClient.get<Record<string, unknown>>(
    `/api/v1/lots/by-barcode/${encodeURIComponent(code)}`
  );
  return normalizeLot(data);
}

export async function postQualityDecision(
  lotId: number,
  decision: 'released' | 'rejected',
  comment: string
): Promise<void> {
  await apiClient.post('/api/v1/quality/decision', {
    lot_id: lotId,
    decision,
    comment,
  });
}
