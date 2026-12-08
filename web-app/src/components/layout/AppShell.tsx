import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Thermometer,
  LayoutDashboard,
  Wifi,
  AlertTriangle,
  TrendingUp,
  User,
  ChevronLeft,
  ChevronRight,
  Bell,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  Monitor,
  ChevronDown,
  Users,
  ClipboardList,
} from 'lucide-react';
import { useKeycloak } from '../../auth/KeycloakContext';
import { useTheme } from '../../context/ThemeContext';
import { fetchAlerts } from '../../api/alerts';
import { fetchUnit } from '../../api/units';
import { cn } from '../../lib/cn';
import { userDisplayName, userInitials, avatarColor } from '../../lib/unitHelpers';

interface NavItem {
  label: string;
  icon: React.ElementType;
  path: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', icon: LayoutDashboard, path: '/dashboard' },
  { label: 'Units', icon: Wifi, path: '/units' },
  { label: 'Alerts', icon: AlertTriangle, path: '/alerts' },
  { label: 'Excursions', icon: TrendingUp, path: '/excursions' },
  { label: 'Profile', icon: User, path: '/profile' },
];

const ADMIN_NAV_ITEMS: NavItem[] = [
  { label: 'Administration', icon: Users, path: '/admin' },
  { label: 'Audit Log', icon: ClipboardList, path: '/audit' },
];

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/units': 'Units',
  '/alerts': 'Alerts',
  '/excursions': 'Excursions',
  '/profile': 'Profile',
  '/admin': 'Administration',
  '/audit': 'Audit Log',
};

interface AppShellProps {
  children: React.ReactNode;
}

function useUnitBreadcrumb(): { parentLabel: string; currentLabel: string } | null {
  const location = useLocation();
  const match = location.pathname.match(/^\/units\/(\d+)/);
  const unitId = match ? Number(match[1]) : null;

  const { data } = useQuery({
    queryKey: ['unit', unitId],
    queryFn: () => fetchUnit(unitId!),
    enabled: unitId !== null && !isNaN(unitId),
  });

  if (!unitId) return null;
  return {
    parentLabel: 'Units',
    currentLabel: data?.name ?? `Unit #${unitId}`,
  };
}

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const Icon = isDark ? Sun : Moon;

  return (
    <button
      onClick={e => setTheme(isDark ? 'light' : 'dark', e.currentTarget)}
      className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
    >
      <Icon className="w-4.5 h-4.5" />
    </button>
  );
}

interface UserMenuProps {
  displayName: string;
  initials: string;
  avatarGradient: string;
  email: string | undefined;
  roles: string[];
  onLogout: () => void;
  onProfile: () => void;
}

function UserMenu({ displayName, initials, avatarGradient, email, roles, onLogout, onProfile }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const SYSTEM_ROLES = ['offline_access', 'uma_authorization', 'default-roles-coldchain'];
  const appRoles = roles.filter(r => !SYSTEM_ROLES.includes(r));
  const topRole = appRoles[0];

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(v => !v)}
        className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 transition-colors"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <div className={`w-7 h-7 rounded-lg bg-gradient-to-br ${avatarGradient} flex items-center justify-center text-xs font-bold text-white`}>
          {initials}
        </div>
        <span className="hidden sm:inline text-sm text-slate-700 dark:text-slate-200 max-w-[120px] truncate">
          {displayName}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.12 }}
            role="menu"
            className="absolute right-0 top-full mt-2 w-72 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-xl shadow-slate-900/10 dark:shadow-black/40 overflow-hidden z-50"
          >
            <div className="p-4 border-b border-slate-200 dark:border-white/10">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {displayName}
              </p>
              {email && (
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{email}</p>
              )}
              {topRole && (
                <span className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full border bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/20">
                  {topRole}
                </span>
              )}
            </div>

            <div className="p-1.5">
              <button
                onClick={() => {
                  setOpen(false);
                  onProfile();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
              >
                <User className="w-4 h-4" />
                Profile
              </button>
            </div>

            <div className="p-1.5 border-t border-slate-200 dark:border-white/10">
              <p className="px-3 py-1 text-xs font-semibold text-slate-500 dark:text-slate-500 uppercase tracking-wider">
                Theme
              </p>
              <div className="grid grid-cols-3 gap-1 p-1">
                {([
                  { value: 'light' as const, label: 'Light', Icon: Sun },
                  { value: 'dark' as const, label: 'Dark', Icon: Moon },
                  { value: 'system' as const, label: 'System', Icon: Monitor },
                ]).map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => setTheme(opt.value)}
                    className={cn(
                      'flex flex-col items-center gap-1 py-2 rounded-lg text-xs font-medium transition-colors',
                      theme === opt.value
                        ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5'
                    )}
                  >
                    <opt.Icon className="w-4 h-4" />
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-1.5 border-t border-slate-200 dark:border-white/10">
              <button
                onClick={() => {
                  setOpen(false);
                  onLogout();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function AppShell({ children }: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useKeycloak();

  const unitCrumb = useUnitBreadcrumb();

  // Open alerts count for bell badge
  const { data: openAlerts } = useQuery({
    queryKey: ['alerts', 'OPEN'],
    queryFn: () => fetchAlerts('OPEN'),
    refetchInterval: 30_000,
  });
  const alertCount = openAlerts?.length ?? 0;

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 1024) setMobileOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const displayName = userDisplayName(user);
  const initials = userInitials(displayName);
  const avatarGradient = avatarColor(displayName);
  const isAdmin = user?.roles.includes('ADMIN') ?? false;

  const topPageTitle =
    PAGE_TITLES[location.pathname] ??
    Object.entries(PAGE_TITLES).find(([k]) => location.pathname.startsWith(k))?.[1] ??
    'CC Monitoring';

  const isActive = (path: string) => {
    if (path === '/dashboard') return location.pathname === '/dashboard';
    return location.pathname.startsWith(path);
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div
        className={cn(
          'flex items-center h-16 border-b shrink-0',
          'border-slate-200 dark:border-white/5',
          collapsed ? 'justify-center px-4' : 'px-5'
        )}
      >
        {!collapsed && (
          <Link to="/dashboard" className="flex items-center gap-2.5 group">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow-lg shadow-blue-500/30">
              <Thermometer className="w-4 h-4 text-white" strokeWidth={2.5} />
            </div>
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
              CC<span className="text-blue-600 dark:text-blue-400"> Monitoring</span>
            </span>
          </Link>
        )}
        {collapsed && (
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow-lg shadow-blue-500/30">
            <Thermometer className="w-4 h-4 text-white" strokeWidth={2.5} />
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-4 px-2 space-y-1">
        {NAV_ITEMS.map(item => {
          const active = isActive(item.path);
          return (
            <Link
              key={item.path}
              to={item.path}
              title={collapsed ? item.label : undefined}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-150 group',
                active
                  ? 'bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-lg shadow-blue-500/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5',
                collapsed ? 'justify-center' : ''
              )}
            >
              <item.icon
                className={cn(
                  'w-5 h-5 shrink-0',
                  active
                    ? 'text-white'
                    : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white'
                )}
              />
              {!collapsed && <span className="text-sm font-medium truncate">{item.label}</span>}
              {!collapsed && item.path === '/alerts' && alertCount > 0 && (
                <span
                  className={cn(
                    'ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded-full',
                    active ? 'bg-white/25 text-white' : 'bg-red-500/15 text-red-600 dark:text-red-400'
                  )}
                >
                  {alertCount}
                </span>
              )}
            </Link>
          );
        })}

        {isAdmin && (
          <>
            <div className={cn('px-3 pt-4 pb-1', collapsed && 'hidden')}>
              <p className="text-[10px] font-semibold text-slate-400 dark:text-slate-600 uppercase tracking-widest">
                Admin
              </p>
            </div>
            {ADMIN_NAV_ITEMS.map(item => {
              const active = isActive(item.path);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-150 group',
                    active
                      ? 'bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-lg shadow-blue-500/20'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5',
                    collapsed ? 'justify-center' : ''
                  )}
                >
                  <item.icon
                    className={cn(
                      'w-5 h-5 shrink-0',
                      active
                        ? 'text-white'
                        : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white'
                    )}
                  />
                  {!collapsed && <span className="text-sm font-medium truncate">{item.label}</span>}
                </Link>
              );
            })}
          </>
        )}
      </nav>

      {/* User footer */}
      <div
        className={cn(
          'border-t p-3 shrink-0 border-slate-200 dark:border-white/5',
          collapsed && 'flex flex-col items-center gap-2'
        )}
      >
        {!collapsed ? (
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${avatarGradient} flex items-center justify-center text-xs font-bold text-white shrink-0`}>
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                {displayName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-500 truncate">
                {user?.email ?? user?.preferred_username}
              </p>
            </div>
            <button
              onClick={logout}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
              aria-label="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <>
            <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${avatarGradient} flex items-center justify-center text-xs font-bold text-white`}>
              {initials}
            </div>
            <button
              onClick={logout}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
              aria-label="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950 overflow-hidden">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'relative hidden lg:flex flex-col shrink-0 transition-[width] duration-300',
          'bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-white/5',
          collapsed ? 'w-[68px]' : 'w-[240px]'
        )}
      >
        <button
          type="button"
          onClick={() => setCollapsed(v => !v)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          className="absolute right-0 top-16 z-20 flex h-7 w-7 translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
        <SidebarContent />
      </aside>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/50 dark:bg-black/60 backdrop-blur-sm"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Mobile drawer */}
      <aside
        className={cn(
          'lg:hidden fixed left-0 top-0 bottom-0 z-50 w-[240px] transition-transform duration-300',
          'bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-white/5',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <SidebarContent />
      </aside>

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top bar */}
        <header className="relative z-10 h-16 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border-b border-slate-200 dark:border-white/5 flex items-center justify-between px-4 sm:px-6 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              className="lg:hidden w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              onClick={() => setMobileOpen(v => !v)}
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            {/* Breadcrumbs */}
            <nav className="flex items-center gap-1.5 text-sm min-w-0" aria-label="Breadcrumb">
              {unitCrumb ? (
                <>
                  <Link
                    to="/units"
                    className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    {unitCrumb.parentLabel}
                  </Link>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-600" />
                  <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[200px] sm:max-w-[320px]">
                    {unitCrumb.currentLabel}
                  </span>
                </>
              ) : (
                <span className="font-semibold text-slate-900 dark:text-white">{topPageTitle}</span>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <ThemeToggle />
            <button
              onClick={() => navigate('/alerts')}
              className="relative w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              aria-label={`Alerts${alertCount > 0 ? `: ${alertCount} open` : ''}`}
            >
              <Bell className="w-4.5 h-4.5" />
              {alertCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-slate-900">
                  {alertCount > 99 ? '99+' : alertCount}
                </span>
              )}
            </button>
            <UserMenu
              displayName={displayName}
              initials={initials}
              avatarGradient={avatarGradient}
              email={user?.email}
              roles={user?.roles ?? []}
              onLogout={logout}
              onProfile={() => navigate('/profile')}
            />
          </div>
        </header>

        {/* Page content with animated transitions */}
        <AnimatePresence mode="wait">
          <motion.main
            key={location.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="flex-1 overflow-y-auto"
          >
            <div className="p-4 sm:p-6 lg:p-8">{children}</div>
          </motion.main>
        </AnimatePresence>
      </div>
    </div>
  );
}
