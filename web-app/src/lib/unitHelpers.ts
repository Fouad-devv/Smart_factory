import type { UnitStatus } from '../types';
import type { KeycloakUser } from '../auth/KeycloakContext';

export interface StatusVisualConfig {
  label: string;
  dot: string;
  pill: string;
  accent: string;
  rank: number;
}

export const STATUS_CONFIG: Record<UnitStatus, StatusVisualConfig> = {
  EXCURSION: {
    label: 'Excursion',
    dot: 'bg-red-500 animate-pulse',
    pill: 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400 border-red-200 dark:border-red-500/20',
    accent: 'border-t-red-500/70',
    rank: 0,
  },
  AT_RISK: {
    label: 'At Risk',
    dot: 'bg-amber-500',
    pill: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/20',
    accent: 'border-t-amber-500/70',
    rank: 1,
  },
  OFFLINE: {
    label: 'Offline',
    dot: 'bg-slate-400',
    pill: 'bg-slate-100 dark:bg-slate-600/40 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-600/40',
    accent: 'border-t-slate-400/70',
    rank: 2,
  },
  ok: {
    label: 'Nominal',
    dot: 'bg-emerald-500',
    pill: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20',
    accent: 'border-t-emerald-500/70',
    rank: 3,
  },
};

export function statusConfig(status: UnitStatus | string): StatusVisualConfig {
  return STATUS_CONFIG[status as UnitStatus] ?? STATUS_CONFIG.ok;
}

/** Lucide icon name per unit type — used as a key to import from lucide-react */
export function unitTypeLucideIcon(type: string | null | undefined): string {
  const lower = (type ?? '').toLowerCase();
  if (lower.includes('freezer'))                             return 'Snowflake';
  if (lower.includes('refrigerator') || lower.includes('fridge')) return 'Thermometer';
  if (lower === 'vehicle' || lower.includes('truck'))                               return 'Truck';
  if (lower.includes('room'))                                return 'Warehouse';
  return 'Box';
}

export function unitTypeLabel(type: string | null | undefined): string {
  const lower = (type ?? '').toLowerCase();
  if (lower.includes('freezer'))                             return 'Freezer';
  if (lower.includes('refrigerator') || lower.includes('fridge')) return 'Refrigerator';
  if (lower === 'vehicle' || lower.includes('truck'))                               return 'Truck';
  if (lower.includes('room'))                                return 'Cold Room';
  return type ?? 'Unit';
}

export function formatTargetTemp(target: number | null | undefined): string {
  if (target === null || target === undefined) return '—';
  const sign = target < 0 ? '−' : '';
  return `${sign}${Math.abs(target)} °C`;
}

export function formatTemp(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  const sign = value < 0 ? '−' : '';
  return `${sign}${Math.abs(value).toFixed(1)} °C`;
}

/** Returns Tailwind text color class based on deviation from target temp. */
export function tempDeviationColor(
  actual: number | null | undefined,
  target: number | null | undefined
): string {
  if (actual == null || target == null) return 'text-slate-500 dark:text-slate-400';
  const dev = Math.abs(actual - target);
  if (dev < 2)  return 'text-emerald-600 dark:text-emerald-400';
  if (dev < 5)  return 'text-amber-600 dark:text-amber-400';
  return 'text-red-600 dark:text-red-400';
}

// ─── User identity helpers ────────────────────────────────────────────────────

export function userDisplayName(user: KeycloakUser | null): string {
  if (!user) return 'User';
  if (user.name) return user.name;
  if (user.given_name || user.family_name) {
    return [user.given_name, user.family_name].filter(Boolean).join(' ');
  }
  return user.preferred_username || user.email || 'User';
}

export function userInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Deterministic avatar color based on name string. */
export function avatarColor(name: string): string {
  const palette = [
    'from-blue-500 to-blue-700',
    'from-violet-500 to-purple-700',
    'from-emerald-500 to-teal-700',
    'from-rose-500 to-pink-700',
    'from-amber-500 to-orange-600',
    'from-cyan-500 to-sky-700',
    'from-indigo-500 to-blue-800',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return palette[Math.abs(hash) % palette.length];
}
