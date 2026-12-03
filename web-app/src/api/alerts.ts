import { apiClient } from './client';
import type { Alert } from '../types';

export async function fetchAlerts(status?: string): Promise<Alert[]> {
  const params: Record<string, string> = {};
  if (status) params['status'] = status;
  const { data } = await apiClient.get<Alert[]>('/api/v1/alerts', { params });
  return data;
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
