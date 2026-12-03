import { useQuery } from '@tanstack/react-query';
import {
  User,
  Mail,
  Shield,
  LogOut,
  Thermometer,
  Wifi,
  CheckCircle,
  Sun,
  Moon,
  Monitor,
  AtSign,
} from 'lucide-react';
import { useKeycloak } from '../auth/KeycloakContext';
import { fetchUnits } from '../api/units';
import { useTheme, type Theme } from '../context/ThemeContext';
import { cn } from '../lib/cn';

const ROLE_COLOR: Record<string, string> = {
  ADMIN: 'bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-500/20',
  QUALITY_MANAGER:
    'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/20',
  OPERATOR:
    'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/20',
  DRIVER:
    'bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-500/20',
  MANAGER:
    'bg-cyan-50 dark:bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-500/20',
};

const SYSTEM_ROLES = ['offline_access', 'uma_authorization', 'default-roles-coldchain'];

export default function ProfilePage() {
  const { user, logout } = useKeycloak();
  const { theme, setTheme } = useTheme();

  const { data: units } = useQuery({
    queryKey: ['units'],
    queryFn: fetchUnits,
  });

  const firstPart =
    user?.given_name && user?.family_name
      ? `${user.given_name} ${user.family_name}`.trim()
      : user?.given_name ?? user?.family_name ?? user?.preferred_username ?? 'User';

  const displayName = firstPart || 'User';

  const initials =
    displayName
      .split(' ')
      .map(n => n[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'U';

  const appRoles = user?.roles?.filter(r => !SYSTEM_ROLES.includes(r)) ?? [];

  const themeOptions: Array<{ value: Theme; label: string; Icon: React.ElementType }> = [
    { value: 'light', label: 'Light', Icon: Sun },
    { value: 'dark', label: 'Dark', Icon: Moon },
    { value: 'system', label: 'System', Icon: Monitor },
  ];

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-6">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-1">Profile</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Your account information and preferences.
        </p>
      </div>

      {/* Identity card */}
      <div className="surface rounded-2xl overflow-hidden mb-4">
        <div className="h-20 bg-gradient-to-r from-blue-200/50 via-blue-100/40 to-indigo-200/40 dark:from-blue-900/40 dark:via-indigo-900/40 dark:to-purple-900/40 relative">
          <div className="absolute -bottom-8 left-5">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center text-xl font-black text-white shadow-lg shadow-blue-500/30 ring-4 ring-white dark:ring-slate-900">
              {initials}
            </div>
          </div>
        </div>

        <div className="pt-10 px-5 pb-5">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">{displayName}</h3>
          {user?.preferred_username && (
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4 flex items-center gap-1">
              <AtSign className="w-3.5 h-3.5" />
              {user.preferred_username}
            </p>
          )}

          <div className="space-y-3">
            {user?.email && (
              <div className="flex items-center gap-3 text-sm">
                <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                </div>
                <span className="text-slate-700 dark:text-slate-300">{user.email}</span>
              </div>
            )}

            {user?.sub && (
              <div className="flex items-center gap-3 text-sm">
                <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                </div>
                <span className="text-slate-700 dark:text-slate-300 font-mono text-xs">
                  {user.sub.slice(0, 8)}…
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Roles */}
      {appRoles.length > 0 && (
        <div className="surface rounded-2xl p-5 mb-4">
          <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
            <Shield className="w-4 h-4 text-slate-500" />
            Roles
          </h4>
          <div className="flex flex-wrap gap-2">
            {appRoles.map(role => (
              <span
                key={role}
                className={cn(
                  'text-xs font-semibold px-2.5 py-1 rounded-full border',
                  ROLE_COLOR[role] ??
                    'bg-slate-100 dark:bg-slate-600/20 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600/20'
                )}
              >
                {role}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Theme preference */}
      <div className="surface rounded-2xl p-5 mb-4">
        <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3">
          Appearance
        </h4>
        <div className="grid grid-cols-3 gap-2">
          {themeOptions.map(opt => (
            <button
              key={opt.value}
              onClick={() => setTheme(opt.value)}
              className={cn(
                'flex flex-col items-center gap-2 py-4 rounded-xl border transition-colors',
                theme === opt.value
                  ? 'bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-300'
                  : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              )}
            >
              <opt.Icon className="w-5 h-5" />
              <span className="text-sm font-medium">{opt.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Assigned units */}
      {units && units.length > 0 && (
        <div className="surface rounded-2xl p-5 mb-6">
          <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
            <Thermometer className="w-4 h-4 text-slate-500" />
            Cold Units ({units.length})
          </h4>
          <div className="space-y-2">
            {units.slice(0, 6).map(unit => (
              <div
                key={unit.id}
                className="flex items-center justify-between py-2 px-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <Wifi className="w-3.5 h-3.5 text-blue-500" />
                  <span className="text-sm text-slate-900 dark:text-white">{unit.name}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-500">
                    {unit.unitCode}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {unit.status === 'ok' && (
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
                  )}
                  <span className="text-xs text-slate-500 dark:text-slate-500">
                    {unit.site?.name}
                  </span>
                </div>
              </div>
            ))}
            {units.length > 6 && (
              <p className="text-xs text-slate-500 dark:text-slate-500 text-center pt-1">
                +{units.length - 6} more units
              </p>
            )}
          </div>
        </div>
      )}

      {/* Sign out */}
      <button
        onClick={logout}
        className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 hover:bg-red-100 dark:hover:bg-red-500/15 transition-colors"
      >
        <LogOut className="w-4 h-4" />
        Sign Out
      </button>
    </div>
  );
}
