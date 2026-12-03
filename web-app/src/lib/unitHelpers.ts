import type { UnitStatus } from '../types';

export interface StatusVisualConfig {
  label: string;
  dot: string;
  pill: string;
  accent: string;
  rank: number; // smaller = more urgent (for ranking/sorting)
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

export function unitTypeEmoji(type: string | null | undefined): string {
  const lower = (type ?? '').toLowerCase();
  if (lower.includes('freezer')) return '❄️';
  if (lower.includes('refrigerator') || lower.includes('fridge')) return '🌡️';
  if (lower.includes('truck')) return '🚛';
  if (lower.includes('room')) return '🏭';
  return '📦';
}

export function unitTypeLabel(type: string | null | undefined): string {
  const lower = (type ?? '').toLowerCase();
  if (lower.includes('freezer')) return 'Freezer';
  if (lower.includes('refrigerator') || lower.includes('fridge')) return 'Refrigerator';
  if (lower.includes('truck')) return 'Truck';
  if (lower.includes('room')) return 'Room';
  return type ?? 'Unit';
}

export function formatTargetTemp(target: number | null | undefined): string {
  if (target === null || target === undefined) return '—';
  // Unicode minus for typographic polish
  const sign = target < 0 ? '−' : '';
  return `${sign}${Math.abs(target)} °C`;
}
