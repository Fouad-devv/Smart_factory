import { apiClient } from './client';
import type { Alert } from '../types';

export async function fetchAlerts(tab?: 'OPEN' | 'ACK'): Promise<Alert[]> {
  const params: Record<string, boolean> = {};
  if (tab === 'OPEN') params['acknowledged'] = false;
  else if (tab === 'ACK') params['acknowledged'] = true;
  const { data } = await apiClient.get('/api/v1/alerts', { params });
  return Array.isArray(data) ? data : (data?.content ?? []);
}

export async function acknowledgeAlert(
  id: number,
  actionTaken: string
): Promise<Alert> {
  const { data } = await apiClient.post<Alert>(`/api/v1/alerts/${id}/acknowledge`, {
    actionTaken,
  });
  return data;
}
