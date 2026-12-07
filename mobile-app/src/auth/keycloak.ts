import * as AuthSession from 'expo-auth-session';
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

export function buildAuthRequest(redirectUri: string, useBrowserReturn = false) {
  return new AuthSession.AuthRequest({
    clientId:            keycloakClientId,
    scopes:              ['openid', 'profile', 'email', 'roles'],
    redirectUri,
    usePKCE:             true,
    responseType:        AuthSession.ResponseType.Code,
    prompt:              AuthSession.Prompt.Login,
    extraParams:         { kc_locale: 'fr', ...(useBrowserReturn && { response_mode: 'fragment' }) },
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

interface PendingLogin {
  state: string;
  codeVerifier: string;
  redirectUri: string;
  callbackUri: string;
  createdAt: number;
}

const PENDING_LOGIN = 'kc_pending_login';

export async function rememberLogin(login: PendingLogin) {
  await store.set(PENDING_LOGIN, JSON.stringify(login));
}

export async function forgetLogin() {
  await store.del(PENDING_LOGIN);
}

// The provider serializes browser, deep-link and startup callbacks so a code is used once.
export async function exchangeLoginReturn(url: string) {
  const saved = await store.get(PENDING_LOGIN);
  if (!saved) return;
  const login: PendingLogin = JSON.parse(saved);
  const separator = url.search(/[?#]/);
  if (separator < 0 || url.slice(0, separator) !== login.redirectUri) return;
  const params = new URLSearchParams(url.slice(separator + 1));
  if (!login.state || params.get('state') !== login.state) return;

  await forgetLogin();
  if (Date.now() - login.createdAt > 10 * 60_000) throw new Error('Sign-in expired. Please sign in again.');
  if (params.has('error')) throw new Error(params.get('error_description') || params.get('error') || 'Sign-in failed.');
  const code = params.get('code');
  if (!code) throw new Error('The sign-in response was incomplete. Please sign in again.');
  return AuthSession.exchangeCodeAsync({
    clientId: keycloakClientId,
    redirectUri: login.callbackUri,
    code,
    extraParams: { code_verifier: login.codeVerifier },
  }, await getDiscovery());
}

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

export async function signOutFromKeycloak() {
  const refreshToken = await loadRefreshToken();
  await clearTokens();
  if (!refreshToken) return;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(`${DISCOVERY_URL}/protocol/openid-connect/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: keycloakClientId, refresh_token: refreshToken }).toString(),
      signal: controller.signal,
    });
    if (!response.ok) console.warn('[Auth] Keycloak sign-out returned', response.status);
  } catch {
    console.warn('[Auth] Could not reach Keycloak during sign-out');
  } finally {
    clearTimeout(timeout);
  }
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
  if (await loadRefreshToken() !== refreshToken) throw new Error('The mobile session has changed');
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
