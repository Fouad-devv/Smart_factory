import { Thermometer, Bell, Package, LogOut, User, Activity, AlertTriangle, TrendingUp, Wifi } from 'lucide-react';
import { useKeycloak } from '../auth/KeycloakContext';

export default function DashboardPage() {
  const { user, logout } = useKeycloak();

  const displayName = user?.given_name
    ? `${user.given_name} ${user.family_name ?? ''}`.trim()
    : user?.preferred_username ?? 'User';

  const initials = displayName
    .split(' ')
    .map(n => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const ROLE_COLOR: Record<string, string> = {
    ADMIN: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    QUALITY_MANAGER: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    OPERATOR: 'bg-green-500/20 text-green-300 border-green-500/30',
    DRIVER: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
    MANAGER: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col">
      {/* Top bar */}
      <header className="bg-slate-900/80 backdrop-blur-xl border-b border-white/5 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow-lg shadow-blue-500/30">
              <Thermometer className="w-4 h-4 text-white" strokeWidth={2.5} />
            </div>
            <span className="text-lg font-bold text-white tracking-tight">
              Smart<span className="text-blue-400">Factory</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg glass flex items-center justify-center cursor-pointer hover:bg-white/10 transition-colors">
              <Bell className="w-4 h-4 text-slate-400" />
            </div>
            <div className="flex items-center gap-2 glass rounded-xl px-3 py-1.5">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-xs font-bold text-white">
                {initials}
              </div>
              <span className="text-sm text-slate-300 hidden sm:block">{user?.preferred_username}</span>
            </div>
            <button
              onClick={logout}
              className="w-8 h-8 rounded-lg glass flex items-center justify-center cursor-pointer hover:bg-white/10 transition-colors"
              aria-label="Logout"
            >
              <LogOut className="w-4 h-4 text-slate-400" />
            </button>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10">
        {/* Welcome banner */}
        <div className="glass rounded-2xl border border-white/5 p-6 mb-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-xl font-black text-white shadow-lg shadow-blue-500/30">
              {initials}
            </div>
            <div>
              <p className="text-slate-400 text-sm">Welcome back,</p>
              <h1 className="text-xl font-bold text-white">{displayName}</h1>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {user?.roles.filter(r => r !== 'offline_access' && r !== 'uma_authorization' && r !== 'default-roles-coldchain').map(role => (
                  <span key={role} className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${ROLE_COLOR[role] ?? 'bg-slate-500/20 text-slate-300 border-slate-500/30'}`}>
                    {role}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-green-400">
            <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            System operational
          </div>
        </div>

        {/* Coming soon panels */}
        <div className="mb-8">
          <h2 className="text-lg font-bold text-white mb-4">Dashboard</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            {[
              { icon: Wifi, label: 'Cold Units', value: '—', color: 'text-blue-400', bg: 'bg-blue-500/10' },
              { icon: AlertTriangle, label: 'Open Alerts', value: '—', color: 'text-orange-400', bg: 'bg-orange-500/10' },
              { icon: TrendingUp, label: 'Excursions', value: '—', color: 'text-rose-400', bg: 'bg-rose-500/10' },
              { icon: Activity, label: 'AI Models', value: '—', color: 'text-purple-400', bg: 'bg-purple-500/10' },
            ].map(card => (
              <div key={card.label} className="glass rounded-2xl p-5">
                <div className={`w-10 h-10 rounded-xl ${card.bg} flex items-center justify-center mb-3`}>
                  <card.icon className={`w-5 h-5 ${card.color}`} />
                </div>
                <div className="text-2xl font-bold text-white mb-0.5">{card.value}</div>
                <div className="text-sm text-slate-500">{card.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Coming soon nav tiles */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            {
              icon: Wifi,
              title: 'Cold Units',
              desc: 'Monitor all refrigerators, freezers, and trucks in real time.',
              color: 'border-blue-500/20',
              iconBg: 'bg-blue-500/10 text-blue-400',
            },
            {
              icon: AlertTriangle,
              title: 'Alerts',
              desc: 'Review and acknowledge open temperature alerts with corrective actions.',
              color: 'border-orange-500/20',
              iconBg: 'bg-orange-500/10 text-orange-400',
            },
            {
              icon: TrendingUp,
              title: 'Excursions',
              desc: 'Full excursion history with MKT calculation and affected lot linking.',
              color: 'border-rose-500/20',
              iconBg: 'bg-rose-500/10 text-rose-400',
            },
            {
              icon: Activity,
              title: 'AI Predictions',
              desc: 'Per-unit LightGBM 30-minute forecasts and anomaly detection status.',
              color: 'border-purple-500/20',
              iconBg: 'bg-purple-500/10 text-purple-400',
            },
            {
              icon: Package,
              title: 'Quality Decisions',
              desc: 'Scan lot barcodes and push accept/reject decisions to Odoo ERP.',
              color: 'border-emerald-500/20',
              iconBg: 'bg-emerald-500/10 text-emerald-400',
            },
            {
              icon: User,
              title: 'Profile',
              desc: 'Manage your account, roles, and assigned cold units.',
              color: 'border-slate-500/20',
              iconBg: 'bg-slate-500/10 text-slate-400',
            },
          ].map(tile => (
            <div
              key={tile.title}
              className={`glass rounded-2xl border ${tile.color} p-6 hover:scale-[1.01] transition-transform cursor-pointer opacity-70 hover:opacity-100`}
            >
              <div className={`w-10 h-10 rounded-xl ${tile.iconBg} flex items-center justify-center mb-4`}>
                <tile.icon className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-white mb-1">{tile.title}</h3>
              <p className="text-sm text-slate-500">{tile.desc}</p>
              <span className="inline-block mt-3 text-xs text-slate-600 glass rounded-full px-2.5 py-0.5">Coming in Phase 2</span>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
