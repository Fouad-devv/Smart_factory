import { useQuery } from '@tanstack/react-query';
import {
  User,
  Mail,
  Shield,
  LogOut,
  Thermometer,
  Wifi,
  CheckCircle,
} from 'lucide-react';
import { useKeycloak } from '../auth/KeycloakContext';
import { fetchUnits } from '../api/units';

const ROLE_COLOR: Record<string, string> = {
  ADMIN:           'bg-purple-500/15 text-purple-300 border-purple-500/20',
  QUALITY_MANAGER: 'bg-blue-500/15 text-blue-300 border-blue-500/20',
  OPERATOR:        'bg-green-500/15 text-green-300 border-green-500/20',
  DRIVER:          'bg-orange-500/15 text-orange-300 border-orange-500/20',
  MANAGER:         'bg-cyan-500/15 text-cyan-300 border-cyan-500/20',
};

const SYSTEM_ROLES = ['offline_access', 'uma_authorization', 'default-roles-coldchain'];

export default function ProfilePage() {
  const { user, logout } = useKeycloak();

  const { data: units } = useQuery({
    queryKey: ['units'],
    queryFn: fetchUnits,
  });

  const displayName = user?.given_name
    ? `${user.given_name} ${user.family_name ?? ''}`.trim()
    : user?.preferred_username ?? 'User';

  const initials = displayName
    .split(' ')
    .map(n => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const appRoles = user?.roles.filter(r => !SYSTEM_ROLES.includes(r)) ?? [];

  return (
    <div className="p-4 sm:p-6 lg:p-8 animate-fade-in max-w-2xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-xl font-bold text-white mb-1">Profile</h2>
        <p className="text-sm text-slate-400">Your account information and assigned resources.</p>
      </div>

      {/* Identity card */}
      <div className="bg-slate-900 border border-white/5 rounded-2xl overflow-hidden mb-4 animate-slide-up">
        {/* Avatar banner */}
        <div className="h-20 bg-gradient-to-r from-blue-900/40 to-indigo-900/40 relative">
          <div className="absolute -bottom-8 left-5">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center text-xl font-black text-white shadow-lg shadow-blue-500/30 ring-4 ring-slate-900">
              {initials}
            </div>
          </div>
        </div>

        <div className="pt-10 px-5 pb-5">
          <h3 className="text-lg font-bold text-white">{displayName}</h3>
          <p className="text-sm text-slate-400 mb-4">@{user?.preferred_username}</p>

          <div className="space-y-3">
            {user?.email && (
              <div className="flex items-center gap-3 text-sm">
                <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4 text-slate-400" />
                </div>
                <span className="text-slate-300">{user.email}</span>
              </div>
            )}

            <div className="flex items-center gap-3 text-sm">
              <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center shrink-0">
                <User className="w-4 h-4 text-slate-400" />
              </div>
              <span className="text-slate-300">{user?.sub ? `ID: ${user.sub.slice(0, 8)}…` : 'Unknown'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Roles */}
      {appRoles.length > 0 && (
        <div className="bg-slate-900 border border-white/5 rounded-2xl p-5 mb-4">
          <h4 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
            <Shield className="w-4 h-4 text-slate-500" />
            Roles
          </h4>
          <div className="flex flex-wrap gap-2">
            {appRoles.map(role => (
              <span
                key={role}
                className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${ROLE_COLOR[role] ?? 'bg-slate-600/20 text-slate-300 border-slate-600/20'}`}
              >
                {role}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Assigned units */}
      {units && units.length > 0 && (
        <div className="bg-slate-900 border border-white/5 rounded-2xl p-5 mb-6">
          <h4 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
            <Thermometer className="w-4 h-4 text-slate-500" />
            Cold Units ({units.length})
          </h4>
          <div className="space-y-2">
            {units.slice(0, 6).map(unit => (
              <div
                key={unit.id}
                className="flex items-center justify-between py-2 px-3 rounded-xl bg-slate-800/50 hover:bg-slate-800 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <Wifi className="w-3.5 h-3.5 text-blue-400" />
                  <span className="text-sm text-white">{unit.name}</span>
                  <span className="text-xs text-slate-500">{unit.unitCode}</span>
                </div>
                <div className="flex items-center gap-2">
                  {unit.status === 'ok' && <CheckCircle className="w-3.5 h-3.5 text-green-400" />}
                  <span className="text-xs text-slate-500">{unit.site?.name}</span>
                </div>
              </div>
            ))}
            {units.length > 6 && (
              <p className="text-xs text-slate-500 text-center pt-1">
                +{units.length - 6} more units
              </p>
            )}
          </div>
        </div>
      )}

      {/* Logout */}
      <button
        onClick={logout}
        className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold text-red-400 bg-red-500/10 border border-red-500/20 hover:bg-red-500/15 transition-colors"
      >
        <LogOut className="w-4 h-4" />
        Sign Out
      </button>
    </div>
  );
}
