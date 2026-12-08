import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bell, TrendingUp, User, Shield, Clock, Package, Copy, Check } from 'lucide-react';
import { fetchAuditLog, type AuditEntry } from '../api/admin';
import { fromNow, formatAbsolute } from '../lib/dates';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { cn } from '../lib/cn';

type FilterTab = 'ALL' | 'ALERT' | 'EXCURSION' | 'USER' | 'LOT';

const FILTER_TABS: Array<{ label: string; value: FilterTab }> = [
  { label: 'All',        value: 'ALL' },
  { label: 'Alerts',     value: 'ALERT' },
  { label: 'Excursions', value: 'EXCURSION' },
  { label: 'Lots',       value: 'LOT' },
  { label: 'Users',      value: 'USER' },
];

function entityIcon(entityType: string) {
  switch (entityType?.toUpperCase()) {
    case 'ALERT':     return Bell;
    case 'EXCURSION': return TrendingUp;
    case 'LOT':       return Package;
    case 'USER':      return User;
    default:          return Shield;
  }
}

function entityIconStyle(entityType: string): string {
  switch (entityType?.toUpperCase()) {
    case 'ALERT':
      return 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/15';
    case 'EXCURSION':
      return 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/15';
    case 'LOT':
      return 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/15';
    case 'USER':
      return 'text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-500/15';
    default:
      return 'text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/60';
  }
}

function actionLabel(action: string): string {
  return (action ?? '')
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
      className="ml-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
      title="Copy ID"
    >
      {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
    </button>
  );
}

function AuditCard({ entry }: { entry: AuditEntry }) {
  const Icon = entityIcon(entry.entityType);
  const iconStyle = entityIconStyle(entry.entityType);

  return (
    <div className="surface px-4 py-3.5 hover:border-slate-300 dark:hover:border-white/10 transition-colors">
      <div className="flex items-start gap-3">
        <div className={cn('mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0', iconStyle)}>
          <Icon className="w-4 h-4" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 flex-wrap mb-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                {actionLabel(entry.action)}
              </span>
              <span className="inline-flex items-center text-xs font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-white/10 max-w-[160px] truncate">
                #{entry.entityId?.length > 12 ? entry.entityId.slice(0, 8) + '…' : entry.entityId}
                <CopyButton value={entry.entityId ?? ''} />
              </span>
            </div>
            <span
              className="text-xs text-slate-500 dark:text-slate-500 shrink-0"
              title={formatAbsolute(entry.createdAt)}
            >
              <Clock className="w-3 h-3 inline mr-1 align-[-1px]" />
              {fromNow(entry.createdAt)}
            </span>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            By{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {entry.performedBy}
            </span>
          </p>

          {entry.details && (
            <p
              className="text-xs text-slate-500 dark:text-slate-500 truncate"
              title={entry.details}
            >
              {entry.details}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function AuditSkeleton() {
  return (
    <div className="surface px-4 py-3.5">
      <div className="flex gap-3">
        <Skeleton className="w-8 h-8 rounded-lg shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-3 w-16" />
          </div>
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-3/4" />
        </div>
      </div>
    </div>
  );
}

export default function AuditPage() {
  const [tab, setTab] = useState<FilterTab>('ALL');

  const { data: entries, isLoading } = useQuery({
    queryKey: ['audit'],
    queryFn: fetchAuditLog,
    refetchInterval: 30_000,
  });

  const filtered = (entries ?? []).filter(e => {
    if (tab === 'ALL') return true;
    return e.entityType?.toUpperCase() === tab;
  });

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Audit Log</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Track all actions performed in the system
        </p>
      </div>

      <div className="flex gap-1 mb-6 surface p-1 rounded-xl w-fit flex-wrap">
        {FILTER_TABS.map(t => {
          const count =
            t.value === 'ALL'
              ? (entries?.length ?? 0)
              : (entries ?? []).filter(e => e.entityType?.toUpperCase() === t.value).length;
          return (
            <button
              key={t.value}
              onClick={() => setTab(t.value)}
              className={cn(
                'text-sm font-semibold px-4 py-1.5 rounded-lg transition-colors',
                tab === t.value
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              )}
            >
              {t.label}
              {count > 0 && (
                <span className="ml-1.5 text-xs opacity-80">({count})</span>
              )}
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 8 }).map((_, i) => <AuditSkeleton key={i} />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface rounded-2xl">
          <EmptyState
            icon={Shield}
            title="No audit entries"
            description={
              tab === 'ALL'
                ? 'No actions have been recorded yet.'
                : `No ${tab.toLowerCase()} actions recorded.`
            }
          />
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(entry => (
            <AuditCard key={entry.id} entry={entry} />
          ))}
        </div>
      )}
    </div>
  );
}
