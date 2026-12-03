import { apiClient } from './client';
import type { Excursion } from '../types';

export async function fetchExcursions(): Promise<Excursion[]> {
  const { data } = await apiClient.get('/api/v1/excursions');
  return Array.isArray(data) ? data : (data?.content ?? []);
}
