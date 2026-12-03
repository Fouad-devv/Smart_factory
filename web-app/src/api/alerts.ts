import { apiClient } from './client';
import type { Alert } from '../types';

export async function fetchAlerts(status?: string): Promise<Alert[]> {
  const params: Record<string, string> = {};
  if (status) params['status'] = status;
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
