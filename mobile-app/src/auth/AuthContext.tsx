import React, {
  createContext, useContext, useEffect, useState, useCallback, useMemo, ReactNode,
} from 'react';
import * as AuthSession from 'expo-auth-session';
import * as Linking from 'expo-linking';
import { Alert, Platform } from 'react-native';
import Constants from 'expo-constants';
import {
  buildAuthRequest, clearTokens, decodeJwt, getDiscovery,
  loadAccessToken, loadRefreshToken, refreshAccessToken, saveTokens,
} from './keycloak';
import type { AuthUser } from '../types';

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  /** true only during the initial startup session-restore check */
  isLoading: boolean;
  /** true while the login browser flow is in progress */
  isLoggingIn: boolean;
  isAuthenticated: boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

/**
 * In Expo Go the custom scheme (coldchain://) is registered dynamically at
 * runtime, so Chrome Custom Tab on Android cannot find it in the static
 * AndroidManifest and silently fails to route the redirect back to the app.
 *
 * exp:// IS in Expo Go's static AndroidManifest, so Chrome always routes it.
 * We detect Expo Go by the presence of expoConfig.hostUri (the Metro bundler
 * address), which is only set when Metro is serving the app (Expo Go / dev).
 * In a standalone app hostUri is undefined so we fall back to Linking.
 */
function buildRedirectUri(): string {
  if (Platform.OS === 'web') return 'http://localhost/auth';

  // hostUri = "10.44.77.54:8083" in Expo Go, undefined in standalone.
  const hostUri: string =
    (Constants.expoConfig as any)?.hostUri ??
    (Constants as any).manifest?.debuggerHost ??
    '';

  if (hostUri) {
    // /--/auth tells Expo Go this is a deep-link callback, not a new project
    // URL. Keycloak accepts it via the exp://* prefix wildcard.
    return `exp://${hostUri}/--/auth`;
  }
  return Linking.createURL('auth');
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser]               = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading]     = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Stable reference — doesn't change after the provider mounts.
  const redirectUri = useMemo(buildRedirectUri, []);

  // ── Restore session on startup ────────────────────────────

  useEffect(() => {
    (async () => {
      try {
        const stored = await loadAccessToken();
        if (stored) {
          applyToken(stored);
          const payload = decodeJwt(stored) as { exp: number };
          const expiresIn = payload.exp * 1000 - Date.now();
          if (expiresIn < 60_000) await silentRefresh();
        }
      } catch (err) {
        console.warn('[Auth] Session restore failed:', err);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  function applyToken(token: string) {
    const claims = decodeJwt(token) as unknown as AuthUser & { exp: number };
    setAccessToken(token);
    setUser({
      sub:                claims.sub,
      preferred_username: claims.preferred_username,
      email:              claims.email,
      roles:              (claims as any).roles ?? [],
      assigned_units:     (claims as any).assigned_units ?? [],
    });
  }

  async function silentRefresh() {
    const rt = await loadRefreshToken();
    if (!rt) return;
    try {
      const discovery = await getDiscovery();
      const tokens = await refreshAccessToken(rt, discovery);
      applyToken(tokens.accessToken);
    } catch {
      await clearTokens();
      setUser(null);
      setAccessToken(null);
    }
  }

  // ── Proactive token refresh — schedule 60s before expiry ──
  useEffect(() => {
    if (!accessToken) return;
    try {
      const { exp } = decodeJwt(accessToken) as { exp: number };
      const msUntilRefresh = exp * 1000 - Date.now() - 60_000;
      if (msUntilRefresh <= 0) {
        silentRefresh();
        return;
      }
      const timer = setTimeout(() => silentRefresh(), msUntilRefresh);
      return () => clearTimeout(timer);
    } catch {
      // malformed token — let the 401 interceptor handle it
    }
  }, [accessToken]);

  // ── Login (Authorization Code + PKCE) ────────────────────

  const login = useCallback(async () => {
    if (Platform.OS === 'web') {
      Alert.alert('Not supported', 'Please use the mobile app.');
      return;
    }

    setIsLoggingIn(true);
    try {
      console.log('[Auth] Login started — redirectUri:', redirectUri);

      const discovery = await getDiscovery();
      console.log('[Auth] Discovery loaded. Auth endpoint:', discovery.authorizationEndpoint);

      const request = buildAuthRequest(redirectUri);

      const result = await request.promptAsync(discovery);

      console.log('[Auth] promptAsync result:', result.type,
        result.type === 'error' ? JSON.stringify(result.params) : '');

      if (result.type === 'error') {
        const msg = result.params?.error_description
          ?? result.params?.error
          ?? 'Unknown auth error';
        Alert.alert('Login Error', msg);
        return;
      }

      if (result.type !== 'success') {
        // Dismissed / cancelled — no alert needed.
        return;
      }

      console.log('[Auth] Exchanging auth code for tokens... codeVerifier present:', !!request.codeVerifier);
      const tokenResult = await AuthSession.exchangeCodeAsync(
        {
          clientId:    request.clientId,
          code:        result.params.code,
          redirectUri,
          extraParams: { code_verifier: request.codeVerifier! },
        },
        discovery
      );

      console.log('[Auth] Token exchange successful.');
      await saveTokens(
        tokenResult.accessToken,
        tokenResult.refreshToken ?? '',
        tokenResult.idToken      ?? ''
      );
      applyToken(tokenResult.accessToken);
    } catch (err: any) {
      console.error('[Auth] Login error:', err);
      Alert.alert('Login Failed', err?.message ?? String(err));
    } finally {
      setIsLoggingIn(false);
    }
  }, [redirectUri]);

  const logout = useCallback(async () => {
    await clearTokens();
    setUser(null);
    setAccessToken(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        isLoading,
        isLoggingIn,
        isAuthenticated: !!user,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
