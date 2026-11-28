import * as AuthSession from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';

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
    scopes:              ['openid', 'profile', 'email', 'roles', 'offline_access'],
    redirectUri,
    usePKCE:             true,
    responseType:        AuthSession.ResponseType.Code,
    extraParams:         { kc_locale: 'fr' },
  });
}

// ── Token storage ─────────────────────────────────────────────

export async function saveTokens(access: string, refresh: string, id: string) {
  await Promise.all([
    SecureStore.setItemAsync(STORE_KEY_ACCESS, access),
    SecureStore.setItemAsync(STORE_KEY_REFRESH, refresh),
    SecureStore.setItemAsync(STORE_KEY_ID, id),
  ]);
}

export async function loadAccessToken(): Promise<string | null> {
  return SecureStore.getItemAsync(STORE_KEY_ACCESS);
}

export async function loadRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(STORE_KEY_REFRESH);
}

export async function clearTokens() {
  await Promise.all([
    SecureStore.deleteItemAsync(STORE_KEY_ACCESS),
    SecureStore.deleteItemAsync(STORE_KEY_REFRESH),
    SecureStore.deleteItemAsync(STORE_KEY_ID),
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
  await saveTokens(result.accessToken, result.refreshToken!, result.idToken!);
  return {
    accessToken:  result.accessToken,
    refreshToken: result.refreshToken!,
    idToken:      result.idToken!,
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
