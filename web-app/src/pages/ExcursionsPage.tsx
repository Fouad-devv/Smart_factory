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

// ─── Status config ────────────────────────────────────────────────────────────
function excursionStatusConfig(status: string) {
  const map: Record<string, { label: string; classes: string; icon: typeof AlertCircle }> = {
    OPEN: {
      label: 'Open',
      classes: 'bg-red-500/15 text-red-400 border-red-500/20',
      icon: AlertCircle,
    },
    ACK: {
      label: 'Acknowledged',
      classes: 'bg-amber-500/15 text-amber-400 border-amber-500/20',
      icon: CheckCircle,
    },
    ACKNOWLEDGED: {
      label: 'Acknowledged',
      classes: 'bg-amber-500/15 text-amber-400 border-amber-500/20',
      icon: CheckCircle,
    },
    CLOSED: {
      label: 'Closed',
      classes: 'bg-green-500/15 text-green-400 border-green-500/20',
      icon: XCircle,
    },
  };
  return map[status] ?? {
    label: status,
    classes: 'bg-slate-500/15 text-slate-400 border-slate-500/20',
    icon: TrendingUp,
  };
}

function duration(start: string, end: string | null): string {
  const startMs = new Date(start).getTime();
  const endMs = end ? new Date(end).getTime() : Date.now();
  const diff = endMs - startMs;
  const totalMins = Math.floor(diff / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${mins}m`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────
function RowSkeleton() {
  return (
    <div className="hidden md:grid grid-cols-7 gap-4 px-5 py-4 border-b border-white/5 animate-pulse">
      {Array.from({ length: 7 }).map((_, i) => (
        <div key={i} className="h-4 bg-slate-800 rounded" />
      ))}
    </div>
  );
}

function CardSkeleton() {
  return (
    <div className="bg-slate-900 border border-white/5 rounded-2xl p-4 animate-pulse md:hidden">
      <div className="h-4 w-32 bg-slate-800 rounded mb-3" />
      <div className="h-3 w-24 bg-slate-800 rounded mb-2" />
      <div className="h-3 w-20 bg-slate-800 rounded" />
    </div>
  );
}

// ─── Excursion Row (desktop) ──────────────────────────────────────────────────
interface ExcursionRowProps {
  ex: Excursion;
}

function ExcursionRow({ ex }: ExcursionRowProps) {
  const cfg = excursionStatusConfig(ex.status);
  const Icon = cfg.icon;
  return (
    <div className="hidden md:grid grid-cols-7 gap-4 px-5 py-4 border-b border-white/5 hover:bg-white/[0.02] transition-colors items-center">
      <div>
        <p className="text-sm font-medium text-white">{ex.unitCode}</p>
        <p className="text-xs text-slate-500">ID: {String(ex.id).slice(0, 8)}</p>
      </div>
      <div>
        <p className="text-sm text-slate-300">{formatDate(ex.startedAt)}</p>
      </div>
      <div>
        <p className="text-sm text-slate-300">{duration(ex.startedAt, ex.endedAt)}</p>
      </div>
      <div>
        <p className={`text-sm font-semibold ${(ex.maxTemp ?? 0) > 10 ? 'text-red-400' : (ex.maxTemp ?? 0) > 5 ? 'text-amber-400' : 'text-green-400'}`}>
          {ex.maxTemp != null ? `${ex.maxTemp.toFixed(1)} °C` : '—'}
        </p>
      </div>
      <div>
        <p className="text-sm text-slate-300">
          {ex.mkt != null ? `${ex.mkt.toFixed(2)} °C` : '—'}
        </p>
      </div>
      <div>
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full border ${cfg.classes}`}>
          <Icon className="w-3 h-3" />
          {cfg.label}
        </span>
      </div>
      <div>
        {(ex.lotIds ?? []).length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {(ex.lotIds ?? []).slice(0, 3).map(lid => (
              <span key={lid} className="text-xs bg-slate-800 text-slate-400 rounded px-1.5 py-0.5">{lid.slice(0, 6)}</span>
            ))}
            {(ex.lotIds ?? []).length > 3 && (
              <span className="text-xs text-slate-500">+{(ex.lotIds ?? []).length - 3}</span>
            )}
          </div>
        ) : (
          <span className="text-xs text-slate-600">—</span>
        )}
      </div>
    </div>
  );
}

// ─── Excursion Card (mobile) ──────────────────────────────────────────────────
function ExcursionCard({ ex }: ExcursionRowProps) {
  const cfg = excursionStatusConfig(ex.status);
  const Icon = cfg.icon;

  return (
    <div className="bg-slate-900 border border-white/5 rounded-2xl p-4 md:hidden">
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="text-sm font-semibold text-white">{ex.unitCode}</p>
          <p className="text-xs text-slate-500">ID: {String(ex.id).slice(0, 8)}…</p>
        </div>
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full border ${cfg.classes}`}>
          <Icon className="w-3 h-3" />
          {cfg.label}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex items-center gap-1.5 text-xs text-slate-400">
          <Clock className="w-3 h-3" />
          <span>{formatDate(ex.startedAt)}</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-400">
          <TrendingUp className="w-3 h-3" />
          <span>{duration(ex.startedAt, ex.endedAt)}</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          <Thermometer className="w-3 h-3 text-red-400" />
          <span className={`font-semibold ${(ex.maxTemp ?? 0) > 10 ? 'text-red-400' : (ex.maxTemp ?? 0) > 5 ? 'text-amber-400' : 'text-green-400'}`}>
            Max {ex.maxTemp != null ? `${ex.maxTemp.toFixed(1)}°C` : '—'}
          </span>
        </div>
        {ex.mkt != null && (
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <span>MKT: {ex.mkt.toFixed(2)}°C</span>
          </div>
        )}
      </div>

      {(ex.lotIds ?? []).length > 0 && (
        <div className="mt-3 pt-3 border-t border-white/5">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1.5">
            <Package className="w-3 h-3" />
            {(ex.lotIds ?? []).length} affected {(ex.lotIds ?? []).length === 1 ? 'lot' : 'lots'}
          </div>
          <div className="flex flex-wrap gap-1">
            {(ex.lotIds ?? []).slice(0, 4).map(lid => (
              <span key={lid} className="text-xs bg-slate-800 text-slate-400 rounded px-1.5 py-0.5">{lid.slice(0, 8)}</span>
            ))}
            {(ex.lotIds ?? []).length > 4 && <span className="text-xs text-slate-500">+{(ex.lotIds ?? []).length - 4} more</span>}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Excursions Page ──────────────────────────────────────────────────────────
export default function ExcursionsPage() {
  const { data: excursions, isLoading } = useQuery({
    queryKey: ['excursions'],
    queryFn: fetchExcursions,
    refetchInterval: 30_000,
  });

  const openCount = excursions?.filter(e => e.status === 'OPEN').length ?? 0;
  const ackCount = excursions?.filter(e => e.status === 'ACK').length ?? 0;
  const closedCount = excursions?.filter(e => e.status === 'CLOSED').length ?? 0;

  return (
    <div className="p-4 sm:p-6 lg:p-8 animate-fade-in">
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-xl font-bold text-white mb-1">Temperature Excursions</h2>
        <p className="text-sm text-slate-400">Complete excursion history with MKT and affected lot tracking.</p>
      </div>

      {/* Summary row */}
      {!isLoading && excursions && (
        <div className="grid grid-cols-3 gap-4 mb-6">
          {[
            { label: 'Open', value: openCount, color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/20' },
            { label: 'Acknowledged', value: ackCount, color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/20' },
            { label: 'Closed', value: closedCount, color: 'text-green-400', bg: 'bg-green-500/10 border-green-500/20' },
          ].map(s => (
            <div key={s.label} className={`bg-slate-900 border ${s.bg} rounded-2xl p-4 text-center`}>
              <div className={`text-2xl font-bold ${s.color} mb-0.5`}>{s.value}</div>
              <div className="text-xs text-slate-500">{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Table header (desktop only) */}
      <div className="hidden md:block bg-slate-900 border border-white/5 rounded-t-2xl">
        <div className="grid grid-cols-7 gap-4 px-5 py-3 border-b border-white/5">
          {['Unit', 'Started', 'Duration', 'Max Temp', 'MKT', 'Status', 'Lots'].map(h => (
            <div key={h} className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{h}</div>
          ))}
        </div>

        {isLoading ? (
          Array.from({ length: 6 }).map((_, i) => <RowSkeleton key={i} />)
        ) : !excursions || excursions.length === 0 ? null : (
          excursions.map(ex => <ExcursionRow key={ex.id} ex={ex} />)
        )}

        {!isLoading && (!excursions || excursions.length === 0) && (
          <div className="px-5 py-16 text-center">
            <TrendingUp className="w-8 h-8 text-slate-700 mx-auto mb-3" />
            <p className="text-slate-500 text-sm">No excursions recorded.</p>
          </div>
        )}
      </div>

      {/* Rounded bottom for desktop table */}
      {!isLoading && excursions && excursions.length > 0 && (
        <div className="hidden md:block bg-slate-900 border border-t-0 border-white/5 rounded-b-2xl h-2" />
      )}

      {/* Mobile cards */}
      {isLoading ? (
        <div className="space-y-3 md:hidden">
          {Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}
        </div>
      ) : !excursions || excursions.length === 0 ? (
        <div className="md:hidden bg-slate-900 border border-white/5 rounded-2xl p-12 text-center">
          <TrendingUp className="w-8 h-8 text-slate-700 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">No excursions recorded.</p>
        </div>
      ) : (
        <div className="space-y-3 md:hidden animate-slide-up">
          {excursions.map(ex => <ExcursionCard key={ex.id} ex={ex} />)}
        </div>
      )}
    </div>
  );
}
