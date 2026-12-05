import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import Keycloak from 'keycloak-js';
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
    }).then(async auth => {
      setAuthenticated(auth);

      if (auth) {
        setToken(kc.token ?? null);
        setApiToken(kc.token ?? null);

        const accessClaims = (kc.tokenParsed  ?? {}) as Record<string, unknown>;
        const idClaims     = (kc.idTokenParsed ?? {}) as Record<string, unknown>;
        let currentUser = claimsToUser({ ...accessClaims, ...idClaims });
        setUser(currentUser);

        // Enrich with OIDC userinfo endpoint — provides given_name, family_name, name.
        const infoResult = await (kc.loadUserInfo() as Promise<Record<string, unknown>>)
          .then(v => v)
          .catch(() => null);

        if (infoResult) {
          currentUser = claimsToUser({ ...accessClaims, ...idClaims, ...infoResult });
          setUser(currentUser);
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
        setUser(claimsToUser({ ...accessClaims, ...idClaims }));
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
