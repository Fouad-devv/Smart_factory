import { apiClient } from './client';

export interface UserDto {
  id: string;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  assignedUnits: string[];
  enabled: boolean;
}

export interface AuditEntry {
  id: number;
  action: string;
  entityType: string;
  entityId: string;
  performedBy: string;
  details: string | null;
  createdAt: string | number;
}

export async function fetchUsers(): Promise<UserDto[]> {
  const { data } = await apiClient.get<UserDto[]>('/api/v1/admin/users');
  return Array.isArray(data) ? data : [];
}

export async function createUser(body: {
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  assignedUnits: string[];
}): Promise<UserDto> {
  const { data } = await apiClient.post<UserDto>('/api/v1/admin/users', body);
  return data;
}

export async function updateUser(
  id: string,
  body: { email: string; firstName: string; lastName: string; role: string; assignedUnits: string[]; enabled: boolean }
): Promise<UserDto> {
  const { data } = await apiClient.put<UserDto>(`/api/v1/admin/users/${id}`, body);
  return data;
}

export async function deleteUser(id: string): Promise<void> {
  await apiClient.delete(`/api/v1/admin/users/${id}`);
}

export async function fetchAuditLog(): Promise<AuditEntry[]> {
  const { data } = await apiClient.get<AuditEntry[]>('/api/v1/audit', { params: { size: 100 } });
  return Array.isArray(data) ? data : (data as any)?.content ?? [];
}
