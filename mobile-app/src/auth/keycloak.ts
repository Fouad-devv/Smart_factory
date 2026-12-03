import * as AuthSession from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const {
  keycloakUrl,
  keycloakRealm,
  keycloakClientId,
} = Constants.expoConfig!.extra as {
  keycloakUrl: string;
  keycloakRealm: string;
  keycloakClientId: string;
};

const DISCOVERY_URL = `${keycloakUrl}/realms/${keycloakRealm}`;

const STORE_KEY_ACCESS  = 'kc_access_token';
const STORE_KEY_REFRESH = 'kc_refresh_token';
const STORE_KEY_ID      = 'kc_id_token';

// ── PKCE discovery ────────────────────────────────────────────

export async function getDiscovery() {
  return AuthSession.fetchDiscoveryAsync(DISCOVERY_URL);
}

export function buildAuthRequest(redirectUri: string) {
  return new AuthSession.AuthRequest({
    clientId:            keycloakClientId,
    scopes:              ['openid', 'profile', 'email', 'roles'],
    redirectUri,
    usePKCE:             true,
    responseType:        AuthSession.ResponseType.Code,
    extraParams:         { kc_locale: 'fr' },
  });
}

// ── Token storage ─────────────────────────────────────────────

// Web doesn't support SecureStore — use a simple in-memory fallback.
const webStore: Record<string, string> = {};
const store = {
  async set(key: string, value: string) {
    if (Platform.OS === 'web') { webStore[key] = value; return; }
    await SecureStore.setItemAsync(key, value);
  },
  async get(key: string): Promise<string | null> {
    if (Platform.OS === 'web') return webStore[key] ?? null;
    return SecureStore.getItemAsync(key);
  },
  async del(key: string) {
    if (Platform.OS === 'web') { delete webStore[key]; return; }
    await SecureStore.deleteItemAsync(key);
  },
};

export async function saveTokens(access: string, refresh: string, id: string) {
  await Promise.all([
    store.set(STORE_KEY_ACCESS, access),
    store.set(STORE_KEY_REFRESH, refresh),
    store.set(STORE_KEY_ID, id),
  ]);
}

export async function loadAccessToken(): Promise<string | null> {
  return store.get(STORE_KEY_ACCESS);
}

export async function loadRefreshToken(): Promise<string | null> {
  return store.get(STORE_KEY_REFRESH);
}

export async function clearTokens() {
  await Promise.all([
    store.del(STORE_KEY_ACCESS),
    store.del(STORE_KEY_REFRESH),
    store.del(STORE_KEY_ID),
  ]);
}

// ── Token refresh ─────────────────────────────────────────────

export async function refreshAccessToken(
  refreshToken: string,
  discovery: AuthSession.DiscoveryDocument
): Promise<{ accessToken: string; refreshToken: string; idToken: string }> {
  const result = await AuthSession.refreshAsync(
    { clientId: keycloakClientId, refreshToken },
    discovery
  );
  if (!result.accessToken) throw new Error('Token refresh failed');
  const newRefresh = result.refreshToken ?? refreshToken;
  const newId      = result.idToken      ?? '';
  await saveTokens(result.accessToken, newRefresh, newId);
  return {
    accessToken:  result.accessToken,
    refreshToken: newRefresh,
    idToken:      newId,
  };
}

// ── JWT decode (no signature check — Keycloak already validated it) ──

export function decodeJwt(token: string): Record<string, unknown> {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Invalid JWT format');
  // Convert URL-safe base64 to standard base64 and restore padding
  let b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const rem = b64.length % 4;
  if (rem) b64 += '='.repeat(4 - rem);
  return JSON.parse(atob(b64));
}
