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

interface KeycloakUser {
  sub: string;
  preferred_username: string;
  email: string;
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

export function KeycloakProvider({ children }: { children: ReactNode }) {
  const [initialized, setInitialized] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [user, setUser] = useState<KeycloakUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const kcRef = useRef<Keycloak | null>(null);

  useEffect(() => {
    if (kcRef.current) return;

    const kc = new Keycloak({
      url: import.meta.env.VITE_KEYCLOAK_URL as string,
      realm: import.meta.env.VITE_KEYCLOAK_REALM as string,
      clientId: import.meta.env.VITE_KEYCLOAK_CLIENT_ID as string,
    });
    kcRef.current = kc;

    kc.init({
      onLoad: 'check-sso',
      pkceMethod: 'S256',
      silentCheckSsoRedirectUri: `${window.location.origin}/silent-check-sso.html`,
      checkLoginIframe: false,
    }).then(auth => {
      setAuthenticated(auth);
      if (auth && kc.tokenParsed) {
        const p = kc.tokenParsed as Record<string, unknown>;
        setUser({
          sub: p['sub'] as string,
          preferred_username: p['preferred_username'] as string,
          email: p['email'] as string,
          given_name: p['given_name'] as string | undefined,
          family_name: p['family_name'] as string | undefined,
          roles: (p['roles'] as string[]) ?? [],
        });
        setToken(kc.token ?? null);
        setApiToken(kc.token ?? null);
      }
      setInitialized(true);
    }).catch(() => {
      setInitialized(true);
    });

    kc.onAuthRefreshSuccess = () => {
      setToken(kc.token ?? null);
      setApiToken(kc.token ?? null);
    };
    kc.onTokenExpired = () => {
      kc.updateToken(60).catch(() => kc.logout());
    };
  }, []);

  const login = () => kcRef.current?.login({ redirectUri: `${window.location.origin}/dashboard` });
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
