import { type ReactNode } from 'react';
import { useKeycloak } from './KeycloakContext';

interface Props {
  children: ReactNode;
}

export default function ProtectedRoute({ children }: Props) {
  const { initialized, authenticated, login } = useKeycloak();

  if (!initialized) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-full border-4 border-blue-500/30 border-t-blue-500 animate-spin" />
          <p className="text-slate-500 dark:text-slate-400 text-sm">Connecting to identity provider…</p>
        </div>
      </div>
    );
  }

  if (!authenticated) {
    login();
    return null;
  }

  return <>{children}</>;
}
