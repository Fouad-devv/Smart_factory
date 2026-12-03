import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_BASE_URL as string | undefined;

export const apiClient = axios.create({
  baseURL: BASE_URL ?? '',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let _token: string | null = null;

export function setApiToken(token: string | null): void {
  _token = token;
}

apiClient.interceptors.request.use(config => {
  if (_token) {
    config.headers = config.headers ?? {};
    config.headers['Authorization'] = `Bearer ${_token}`;
  }
  return config;
});
