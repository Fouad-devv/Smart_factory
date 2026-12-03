import { apiClient } from './client';
import type { Excursion } from '../types';

export async function fetchExcursions(): Promise<Excursion[]> {
  const { data } = await apiClient.get<Excursion[]>('/api/v1/excursions');
  return data;
}
