import React, {
  createContext, useContext, useEffect, useState, useCallback, useRef, ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Alert, Platform } from 'react-native';
import Constants from 'expo-constants';
import { getExpoGoProjectConfig, isRunningInExpoGo } from 'expo';
import {
  buildAuthRequest, clearTokens, decodeJwt, exchangeLoginReturn, forgetLogin, getDiscovery, rememberLogin,
  loadAccessToken, loadRefreshToken, refreshAccessToken, saveTokens, signOutFromKeycloak,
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

async function getLoginRedirects() {
  const launchUrl = await Linking.getInitialURL();
  const project = getExpoGoProjectConfig() ?? Constants.expoGoConfig;
  const expoLaunch = launchUrl?.match(/^(exps?):\/\//);
  if (isRunningInExpoGo() || expoLaunch || (__DEV__ && project?.debuggerHost && !launchUrl)) {
    const host = project?.debuggerHost || Constants.expoConfig?.hostUri;
    if (!host) throw new Error('Open the project from its Expo Go QR code and try again.');
    const secure = expoLaunch?.[1] === 'exps';
    return {
      redirectUri: `${secure ? 'exps' : 'exp'}://${host}/--/auth`,
      callbackUri: `${secure ? 'https' : 'http'}://${host}/expo-return.html`,
      useBrowserReturn: true,
    };
  }
  const redirectUri = Linking.createURL('auth');
  return { redirectUri, callbackUri: redirectUri, useBrowserReturn: false };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const sessionVersion = useRef(0);
  const signingOut = useRef(false);
  const [user, setUser]               = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading]     = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const authWork = useRef(Promise.resolve());
  const loginOpen = useRef(false);
  const enqueue = useCallback((work: () => Promise<void>) => {
    const next = authWork.current.then(work);
    authWork.current = next.catch(() => {});
    return next;
  }, []);

  const handleReturn = useCallback((url: string) => {
    const version = sessionVersion.current;
    return enqueue(async () => {
      if (signingOut.current || version !== sessionVersion.current) return;
      const tokens = await exchangeLoginReturn(url);
      if (!tokens || version !== sessionVersion.current) return;
      await saveTokens(tokens.accessToken, tokens.refreshToken ?? '', tokens.idToken ?? '');
      if (version === sessionVersion.current) {
        applyToken(tokens.accessToken);
        if (__DEV__) console.info('[Auth] Sign-in completed');
      }
    }).catch((err: Error) => {
      if (version === sessionVersion.current) Alert.alert('Login Failed', err.message);
    });
  }, [enqueue]);

  // ── Restore session on startup ────────────────────────────

  useEffect(() => {
    let active = true;
    const subscription = Linking.addEventListener('url', ({ url }) => { void handleReturn(url); });
    void enqueue(async () => {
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
      }
    }).then(async () => {
      // Expo Go may restart the JS runtime when Android opens the return link.
      if (!active || Platform.OS === 'web') return;
      const initial = await Linking.getInitialURL();
      const latest = Linking.getLinkingURL();
      for (const url of new Set([initial, latest])) {
        if (active && url) await handleReturn(url);
      }
    }).catch(() => {
      console.warn('[Auth] Could not recover the sign-in link.');
    }).finally(() => {
      if (active) setIsLoading(false);
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [enqueue, handleReturn]);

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
    if (signingOut.current) return;
    const version = sessionVersion.current;
    const rt = await loadRefreshToken();
    if (!rt) return;
    try {
      const discovery = await getDiscovery();
      const tokens = await refreshAccessToken(rt, discovery);
      if (version === sessionVersion.current) applyToken(tokens.accessToken);
    } catch {
      if (version !== sessionVersion.current || await loadRefreshToken() !== rt) return;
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

    if (loginOpen.current || signingOut.current) return;
    loginOpen.current = true;
    const version = ++sessionVersion.current;
    setIsLoggingIn(true);
    try {
      await enqueue(forgetLogin);
      const { redirectUri, callbackUri, useBrowserReturn } = await getLoginRedirects();
      const request = buildAuthRequest(callbackUri, useBrowserReturn);
      const url = await request.makeAuthUrlAsync(await getDiscovery());
      const codeVerifier = request.codeVerifier;
      if (!codeVerifier) throw new Error('Could not start secure sign-in. Please try again.');
      if (version !== sessionVersion.current) return;
      await enqueue(() => rememberLogin({
        redirectUri, callbackUri, state: request.state, codeVerifier, createdAt: Date.now(),
      }));
      if (version !== sessionVersion.current) return;
      if (__DEV__) console.info('[Auth] Opening a fresh sign-in form');
      const browser = await WebBrowser.openAuthSessionAsync(url, redirectUri, {
        // Expo sets FLAG_ACTIVITY_NO_HISTORY only when a separate tab opens without the proxy.
        // Android can then remove the login form as soon as the callback opens Expo Go.
        ...(Platform.OS === 'android' && {
          createTask: true,
          useProxyActivity: false,
          showInRecents: false,
        }),
        preferEphemeralSession: true,
      });
      if (__DEV__) console.info('[Auth] Browser returned:', browser.type);
      // Android can report dismissal before the separate Linking event arrives.
      if (browser.type === 'success') await handleReturn(browser.url);
    } catch (err: any) {
      Alert.alert('Login Failed', err?.message ?? String(err));
    } finally {
      loginOpen.current = false;
      setIsLoggingIn(false);
    }
  }, [enqueue, handleReturn]);

  const logout = useCallback(async () => {
    if (signingOut.current) return;
    signingOut.current = true;
    sessionVersion.current++;
    try {
      await enqueue(async () => {
        await forgetLogin();
        await signOutFromKeycloak();
      });
      queryClient.clear();
      setUser(null);
      setAccessToken(null);
    } finally {
      signingOut.current = false;
    }
  }, [queryClient, enqueue]);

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
