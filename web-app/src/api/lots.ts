import { apiClient } from './client';
import type { Lot } from '../types';

export async function fetchLotByBarcode(code: string): Promise<Lot> {
  const { data } = await apiClient.get<Lot>(`/api/v1/lots/by-barcode/${encodeURIComponent(code)}`);
  return data;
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
