import React, {
  createContext, useContext, useEffect, useState, useCallback, ReactNode,
} from 'react';
import * as AuthSession from 'expo-auth-session';
import * as Linking from 'expo-linking';
import {
  buildAuthRequest, clearTokens, decodeJwt, getDiscovery,
  loadAccessToken, loadRefreshToken, refreshAccessToken, saveTokens,
} from './keycloak';
import type { AuthUser } from '../types';

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser]               = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading]     = useState(true);

  const redirectUri = Linking.createURL('auth');

  // ── Restore session on startup ────────────────────────────

  useEffect(() => {
    (async () => {
      try {
        const stored = await loadAccessToken();
        if (stored) {
          applyToken(stored);
          // Silently refresh if close to expiry
          const payload = decodeJwt(stored) as { exp: number };
          const expiresIn = payload.exp * 1000 - Date.now();
          if (expiresIn < 60_000) await silentRefresh();
        }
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

  // ── Login (Authorization Code + PKCE) ────────────────────

  const login = useCallback(async () => {
    setIsLoading(true);
    try {
      const discovery = await getDiscovery();
      const request   = buildAuthRequest(redirectUri);

      const result = await request.promptAsync(discovery);
      if (result.type !== 'success') return;

      const tokenResult = await AuthSession.exchangeCodeAsync(
        {
          clientId:    request.clientId,
          code:        result.params.code,
          redirectUri,
          extraParams: { code_verifier: request.codeVerifier! },
        },
        discovery
      );

      await saveTokens(
        tokenResult.accessToken,
        tokenResult.refreshToken!,
        tokenResult.idToken!
      );
      applyToken(tokenResult.accessToken);
    } finally {
      setIsLoading(false);
    }
  }, [redirectUri]);

  // ── Logout ────────────────────────────────────────────────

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
