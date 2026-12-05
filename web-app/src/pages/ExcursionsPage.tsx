import { useQuery } from '@tanstack/react-query';
import {
  TrendingUp,
  Clock,
  Thermometer,
  Package,
  CheckCircle,
  AlertCircle,
  XCircle,
} from 'lucide-react';
import { fetchExcursions } from '../api/excursions';
import type { Excursion } from '../types';
import { formatAbsolute, formatDuration } from '../lib/dates';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { cn } from '../lib/cn';

function excursionStatusConfig(status: string) {
  const normalized = (status ?? '').toUpperCase();
  const map: Record<string, { label: string; pill: string; icon: typeof AlertCircle }> = {
    OPEN: {
      label: 'Open',
      pill: 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400 border-red-200 dark:border-red-500/20',
      icon: AlertCircle,
    },
    ACK: {
      label: 'Acknowledged',
      pill: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/20',
      icon: CheckCircle,
    },
    ACKNOWLEDGED: {
      label: 'Acknowledged',
      pill: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/20',
      icon: CheckCircle,
    },
    CLOSED: {
      label: 'Closed',
      pill: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20',
      icon: XCircle,
    },
  };
  return (
    map[normalized] ?? {
      label: status ?? '—',
      pill: 'bg-slate-100 dark:bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-500/20',
      icon: TrendingUp,
    }
  );
}

// In an excursion table, any maxTemp value is by definition a breach.
// Use red unconditionally; the value itself communicates the magnitude.
function tempClass(_t: number | null | undefined): string {
  return 'text-red-600 dark:text-red-400';
}

function ExcursionRow({ ex }: { ex: Excursion }) {
  const cfg = excursionStatusConfig(ex.status);
  const Icon = cfg.icon;
  return (
    <div className="hidden md:grid grid-cols-7 gap-4 px-5 py-4 border-b border-slate-200 dark:border-white/5 hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors items-center">
      <div>
        <p className="text-sm font-medium text-slate-900 dark:text-white">{ex.unitCode}</p>
      </div>
      <div>
        <p className="text-sm text-slate-600 dark:text-slate-300">{formatAbsolute(ex.startedAt)}</p>
      </div>
      <div>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {formatDuration(ex.startedAt, ex.endedAt)}
        </p>
      </div>
      <div>
        <p className={cn('text-sm font-semibold', tempClass(ex.maxTemp))}>
          {ex.maxTemp != null ? `${ex.maxTemp.toFixed(1)} °C` : '—'}
        </p>
      </div>
      <div>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {ex.mkt != null ? `${ex.mkt.toFixed(2)} °C` : '—'}
        </p>
      </div>
      <div>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full border',
            cfg.pill
          )}
        >
          <Icon className="w-3 h-3" />
          {cfg.label}
        </span>
      </div>
      <div>
        {(ex.lotIds ?? []).length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {(ex.lotIds ?? []).slice(0, 3).map(lid => (
              <span
                key={lid}
                className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded px-1.5 py-0.5"
              >
                {lid.slice(0, 6)}
              </span>
            ))}
            {(ex.lotIds ?? []).length > 3 && (
              <span className="text-xs text-slate-500">+{(ex.lotIds ?? []).length - 3}</span>
            )}
          </div>
        ) : (
          <span className="text-xs text-slate-400 dark:text-slate-600">—</span>
        )}
      </div>
    </div>
  );
}

function ExcursionCard({ ex }: { ex: Excursion }) {
  const cfg = excursionStatusConfig(ex.status);
  const Icon = cfg.icon;

  return (
    <div className="surface rounded-2xl p-4 md:hidden">
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{ex.unitCode}</p>
        </div>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full border',
            cfg.pill
          )}
        >
          <Icon className="w-3 h-3" />
          {cfg.label}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <Clock className="w-3 h-3" />
          <span>{formatAbsolute(ex.startedAt)}</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <TrendingUp className="w-3 h-3" />
          <span>{formatDuration(ex.startedAt, ex.endedAt)}</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          <Thermometer className="w-3 h-3 text-red-500" />
          <span className={cn('font-semibold', tempClass(ex.maxTemp))}>
            Max {ex.maxTemp != null ? `${ex.maxTemp.toFixed(1)}°C` : '—'}
          </span>
        </div>
        {ex.mkt != null && (
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span>MKT: {ex.mkt.toFixed(2)}°C</span>
          </div>
        )}
      </div>

      {(ex.lotIds ?? []).length > 0 && (
        <div className="mt-3 pt-3 border-t border-slate-200 dark:border-white/5">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-500 mb-1.5">
            <Package className="w-3 h-3" />
            {(ex.lotIds ?? []).length} affected {(ex.lotIds ?? []).length === 1 ? 'lot' : 'lots'}
          </div>
          <div className="flex flex-wrap gap-1">
            {(ex.lotIds ?? []).slice(0, 4).map(lid => (
              <span
                key={lid}
                className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded px-1.5 py-0.5"
              >
                {lid.slice(0, 8)}
              </span>
            ))}
            {(ex.lotIds ?? []).length > 4 && (
              <span className="text-xs text-slate-500">
                +{(ex.lotIds ?? []).length - 4} more
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ExcursionsPage() {
  const { data: excursions, isLoading } = useQuery({
    queryKey: ['excursions'],
    queryFn: fetchExcursions,
    refetchInterval: 30_000,
  });

  const normStatus = (s: string) => (s ?? '').toUpperCase();
  const list = excursions ?? [];
  const openCount = list.filter(e => normStatus(e.status) === 'OPEN').length;
  const ackCount = list.filter(e => ['ACK', 'ACKNOWLEDGED'].includes(normStatus(e.status))).length;
  const closedCount = list.filter(e => normStatus(e.status) === 'CLOSED').length;

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-1">
          Temperature Excursions
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Complete excursion history with MKT and affected lot tracking.
        </p>
      </div>

      {!isLoading && list.length > 0 && (
        <div className="grid grid-cols-3 gap-4 mb-6">
          {[
            { label: 'Open', value: openCount, color: 'text-red-600 dark:text-red-400', bg: 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/20' },
            { label: 'Acknowledged', value: ackCount, color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20' },
            { label: 'Closed', value: closedCount, color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20' },
          ].map(s => (
            <div
              key={s.label}
              className={cn('surface border rounded-2xl p-4 text-center', s.bg)}
            >
              <div className={cn('text-2xl font-bold mb-0.5', s.color)}>{s.value}</div>
              <div className="text-xs text-slate-500 dark:text-slate-500">{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Desktop table */}
      <div className="hidden md:block surface rounded-2xl overflow-hidden">
        <div className="grid grid-cols-7 gap-4 px-5 py-3 border-b border-slate-200 dark:border-white/5">
          {['Unit', 'Started', 'Duration', 'Max Temp', 'MKT', 'Status', 'Lots'].map(h => (
            <div
              key={h}
              className="text-xs font-semibold text-slate-500 dark:text-slate-500 uppercase tracking-wider"
            >
              {h}
            </div>
          ))}
        </div>

        {isLoading ? (
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="hidden md:grid grid-cols-7 gap-4 px-5 py-4 border-b border-slate-200 dark:border-white/5">
              {Array.from({ length: 7 }).map((__, j) => (
                <Skeleton key={j} className="h-4" />
              ))}
            </div>
          ))
        ) : list.length === 0 ? (
          <EmptyState
            icon={TrendingUp}
            title="No excursions recorded"
            description="Temperature excursions will appear here."
          />
        ) : (
          list.map(ex => <ExcursionRow key={ex.id} ex={ex} />)
        )}
      </div>

      {/* Mobile cards */}
      {isLoading ? (
        <div className="space-y-3 md:hidden">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="md:hidden surface rounded-2xl">
          <EmptyState
            icon={TrendingUp}
            title="No excursions recorded"
            description="Temperature excursions will appear here."
          />
        </div>
      ) : (
        <div className="space-y-3 md:hidden">
          {list.map(ex => (
            <ExcursionCard key={ex.id} ex={ex} />
          ))}
        </div>
      )}
    </div>
  );
}
