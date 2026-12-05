import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import Keycloak, { type KeycloakProfile } from 'keycloak-js';
import { setApiToken } from '../api/client';

export interface KeycloakUser {
  sub: string;
  preferred_username: string;
  email?: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  roles: string[];
}

interface KeycloakCtx {
  keycloak: Keycloak | null;
  initialized: boolean;
  authenticated: boolean;
  user: KeycloakUser | null;
  login: () => void;
  logout: () => void;
  token: string | null;
}

const KeycloakContext = createContext<KeycloakCtx>({
  keycloak: null,
  initialized: false,
  authenticated: false,
  user: null,
  login: () => {},
  logout: () => {},
  token: null,
});

function parseRoles(p: Record<string, unknown>): string[] {
  const realmRoles =
    ((p['realm_access'] as Record<string, unknown>)?.['roles'] as string[]) ?? [];
  const resourceRoles =
    ((p['resource_access'] as Record<string, Record<string, unknown>>)?.['web-app']?.['roles'] as string[]) ?? [];
  const tokenRoles = (p['roles'] as string[]) ?? [];
  return Array.from(new Set([...realmRoles, ...resourceRoles, ...tokenRoles]));
}

function claimsToUser(p: Record<string, unknown>): KeycloakUser {
  return {
    sub: (p['sub'] as string) ?? '',
    preferred_username: (p['preferred_username'] as string) ?? '',
    email: (p['email'] as string | undefined),
    name: (p['name'] as string | undefined),
    given_name: (p['given_name'] as string | undefined),
    family_name: (p['family_name'] as string | undefined),
    roles: parseRoles(p),
  };
}

function applyProfile(base: KeycloakUser, profile: KeycloakProfile): KeycloakUser {
  const firstName = profile.firstName?.trim() ?? '';
  const lastName  = profile.lastName?.trim()  ?? '';
  const fullName  = [firstName, lastName].filter(Boolean).join(' ');
  return {
    ...base,
    preferred_username: base.preferred_username || profile.username || '',
    given_name:  base.given_name  || firstName  || undefined,
    family_name: base.family_name || lastName   || undefined,
    name:        base.name        || fullName   || undefined,
    email:       base.email       || profile.email,
  };
}

export function KeycloakProvider({ children }: { children: ReactNode }) {
  const [initialized,   setInitialized]   = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [user,          setUser]          = useState<KeycloakUser | null>(null);
  const [token,         setToken]         = useState<string | null>(null);
  const kcRef = useRef<Keycloak | null>(null);

  useEffect(() => {
    if (kcRef.current) return;

    const kc = new Keycloak({
      url:      import.meta.env.VITE_KEYCLOAK_URL as string,
      realm:    import.meta.env.VITE_KEYCLOAK_REALM as string,
      clientId: import.meta.env.VITE_KEYCLOAK_CLIENT_ID as string,
    });
    kcRef.current = kc;

    kc.init({
      onLoad: 'check-sso',
      pkceMethod: 'S256',
      checkLoginIframe: false,
      // silentCheckSsoRedirectUri removed — it triggers repeated scope-validation
      // errors on this Keycloak setup and isn't needed for basic SSO detection.
    }).then(async auth => {
      setAuthenticated(auth);

      if (auth) {
        setToken(kc.token ?? null);
        setApiToken(kc.token ?? null);

        // Merge access token + ID token (ID token carries identity claims).
        const accessClaims = (kc.tokenParsed  ?? {}) as Record<string, unknown>;
        const idClaims     = (kc.idTokenParsed ?? {}) as Record<string, unknown>;
        // idClaims last → wins for profile fields; accessClaims contributes roles.
        let currentUser = claimsToUser({ ...accessClaims, ...idClaims });
        setUser(currentUser);

        // Run both enrichment calls in parallel; use whichever succeeds.
        // loadUserInfo  → OIDC /userinfo endpoint (same CORS origin as login, usually works)
        // loadUserProfile → Keycloak Account API (requires Web Origins in Keycloak config)
        const [infoResult, profileResult] = await Promise.allSettled([
          kc.loadUserInfo() as Promise<Record<string, unknown>>,
          kc.loadUserProfile(),
        ]);

        if (infoResult.status === 'fulfilled') {
          currentUser = claimsToUser({ ...accessClaims, ...idClaims, ...infoResult.value });
        }
        if (profileResult.status === 'fulfilled') {
          currentUser = applyProfile(currentUser, profileResult.value);
        }
        setUser(currentUser);

        // Dev helper — shows exactly what each source returned.
        if (import.meta.env.DEV) {
          console.table({
            'token sub':              accessClaims['sub'],
            'token preferred_username': accessClaims['preferred_username'] ?? '(missing)',
            'idToken preferred_username': idClaims['preferred_username'] ?? '(missing)',
            'userinfo result':        infoResult.status,
            'userinfo preferred_username': infoResult.status === 'fulfilled'
              ? (infoResult.value['preferred_username'] ?? '(missing)') : 'n/a',
            'profile result':         profileResult.status,
            'profile username':       profileResult.status === 'fulfilled'
              ? (profileResult.value.username ?? '(missing)') : 'n/a',
            'profile firstName':      profileResult.status === 'fulfilled'
              ? (profileResult.value.firstName ?? '(missing)') : 'n/a',
            'profile lastName':       profileResult.status === 'fulfilled'
              ? (profileResult.value.lastName ?? '(missing)') : 'n/a',
          });
        }
      }

      setInitialized(true);
    }).catch(() => {
      setInitialized(true);
    });

    kc.onAuthRefreshSuccess = () => {
      setToken(kc.token ?? null);
      setApiToken(kc.token ?? null);
      if (kc.tokenParsed) {
        const accessClaims = kc.tokenParsed as Record<string, unknown>;
        const idClaims     = (kc.idTokenParsed ?? {}) as Record<string, unknown>;
        const refreshedUser = claimsToUser({ ...accessClaims, ...idClaims });
        setUser(refreshedUser);
        kc.loadUserProfile()
          .then(profile => setUser(applyProfile(refreshedUser, profile)))
          .catch(() => {});
      }
    };

    kc.onTokenExpired = () => {
      kc.updateToken(60).catch(() => kc.logout());
    };
  }, []);

  const login  = () => kcRef.current?.login({ redirectUri: `${window.location.origin}/dashboard` });
  const logout = () => kcRef.current?.logout({ redirectUri: window.location.origin });

  return (
    <KeycloakContext.Provider value={{
      keycloak: kcRef.current,
      initialized,
      authenticated,
      user,
      login,
      logout,
      token,
    }}>
      {children}
    </KeycloakContext.Provider>
  );
}

export const useKeycloak = () => useContext(KeycloakContext);
