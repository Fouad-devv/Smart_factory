import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Wifi,
  AlertTriangle,
  TrendingUp,
  Activity,
  RefreshCw,
  Thermometer,
  Factory,
  CheckCircle,
  XCircle,
  Clock,
  WifiOff,
} from 'lucide-react';
import { fetchUnits } from '../api/units';
import { fetchAlerts } from '../api/alerts';
import { fetchExcursions } from '../api/excursions';
import type { ColdUnit, UnitStatus } from '../types';

// ─── Animated counter ────────────────────────────────────────────────────────
function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const start = display;
    const diff = value - start;
    const duration = 600;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(start + diff * eased));
      if (progress < 1) rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return <span>{display}</span>;
}

// ─── Status helpers ───────────────────────────────────────────────────────────
function statusBadge(status: UnitStatus) {
  const map: Record<UnitStatus, { label: string; classes: string; dot: string }> = {
    ok: { label: 'OK', classes: 'bg-green-500/15 text-green-400 border-green-500/20', dot: 'bg-green-400' },
    AT_RISK: { label: 'At Risk', classes: 'bg-amber-500/15 text-amber-400 border-amber-500/20', dot: 'bg-amber-400' },
    EXCURSION: { label: 'Excursion', classes: 'bg-red-500/15 text-red-400 border-red-500/20', dot: 'bg-red-400' },
    OFFLINE: { label: 'Offline', classes: 'bg-slate-600/40 text-slate-400 border-slate-600/40', dot: 'bg-slate-500' },
  };
  const cfg = map[status] ?? map['ok'];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full border ${cfg.classes}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot} animate-pulse`} />
      {cfg.label}
    </span>
  );
}

function unitTypeIcon(type: string) {
  const lower = type.toLowerCase();
  if (lower.includes('freezer')) return <span title="Freezer">❄️</span>;
  if (lower.includes('refrigerator') || lower.includes('fridge')) return <span title="Refrigerator">🌡️</span>;
  if (lower.includes('truck')) return <span title="Truck">🚛</span>;
  if (lower.includes('room')) return <span title="Room">🏭</span>;
  return <Thermometer className="w-4 h-4 text-slate-400" />;
}

// ─── Skeleton ────────────────────────────────────────────────────────────────
function SkeletonCard() {
  return (
    <div className="bg-slate-900 border border-white/5 rounded-2xl p-5 animate-pulse">
      <div className="flex justify-between items-start mb-4">
        <div className="h-4 w-24 bg-slate-800 rounded" />
        <div className="h-5 w-16 bg-slate-800 rounded-full" />
      </div>
      <div className="h-7 w-16 bg-slate-800 rounded mb-1" />
      <div className="h-3 w-20 bg-slate-800 rounded mb-4" />
      <div className="h-px bg-slate-800 mb-3" />
      <div className="flex justify-between">
        <div className="h-3 w-24 bg-slate-800 rounded" />
        <div className="h-3 w-16 bg-slate-800 rounded" />
      </div>
    </div>
  );
}

function KpiSkeleton() {
  return (
    <div className="bg-slate-900 border border-white/5 rounded-2xl p-5 animate-pulse">
      <div className="flex items-center justify-between mb-3">
        <div className="w-10 h-10 bg-slate-800 rounded-xl" />
        <div className="h-3 w-16 bg-slate-800 rounded" />
      </div>
      <div className="h-8 w-12 bg-slate-800 rounded mb-1" />
      <div className="h-3 w-24 bg-slate-800 rounded" />
    </div>
  );
}

// ─── Unit Card ────────────────────────────────────────────────────────────────
interface UnitCardProps {
  unit: ColdUnit;
}

function UnitCard({ unit }: UnitCardProps) {
  const navigate = useNavigate();

  const statusAccent: Record<UnitStatus, string> = {
    ok: 'border-t-green-500/50',
    AT_RISK: 'border-t-amber-500/50',
    EXCURSION: 'border-t-red-500/50',
    OFFLINE: 'border-t-slate-600/50',
  };
  const accent = statusAccent[unit.status] ?? statusAccent['ok'];

  return (
    <button
      onClick={() => navigate(`/units/${unit.id}`)}
      className={`w-full text-left bg-slate-900 border border-white/5 border-t-2 ${accent} rounded-2xl p-5 hover:scale-[1.02] hover:border-white/10 transition-all duration-200 cursor-pointer group`}
    >
      <div className="flex justify-between items-start mb-3">
        <div className="flex items-center gap-2">
          <span className="text-lg leading-none">{unitTypeIcon(unit.unitType)}</span>
          <div>
            <p className="text-sm font-semibold text-white leading-tight truncate max-w-[140px]">{unit.name}</p>
            <p className="text-xs text-slate-500">{unit.unitCode}</p>
          </div>
        </div>
        {statusBadge(unit.status)}
      </div>

      <div className="flex items-end gap-1 mb-1">
        {unit.targetTemp !== null ? (
          <>
            <span className="text-2xl font-bold text-white">{unit.targetTemp}°</span>
            <span className="text-sm text-slate-500 mb-0.5">C target</span>
          </>
        ) : (
          <span className="text-sm text-slate-500">No target set</span>
        )}
      </div>

      <div className="flex items-center justify-between mt-3 pt-3 border-t border-white/5">
        <span className="text-xs text-slate-500 truncate">{unit.site?.name ?? '—'}</span>
        <span className="text-xs text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity">View →</span>
      </div>
    </button>
  );
}

// ─── Dashboard Page ───────────────────────────────────────────────────────────
export default function DashboardPage() {
  const { data: units, isLoading: unitsLoading, dataUpdatedAt, refetch } = useQuery({
    queryKey: ['units'],
    queryFn: fetchUnits,
    refetchInterval: 15_000,
  });

  const { data: alerts, isLoading: alertsLoading } = useQuery({
    queryKey: ['alerts', 'OPEN'],
    queryFn: () => fetchAlerts('OPEN'),
    refetchInterval: 15_000,
  });

  const { data: excursions, isLoading: excursionsLoading } = useQuery({
    queryKey: ['excursions'],
    queryFn: fetchExcursions,
    refetchInterval: 15_000,
  });

  const totalUnits = units?.length ?? 0;
  const openAlerts = alerts?.length ?? 0;
  const activeExcursions = excursions?.filter(e => e.status === 'OPEN').length ?? 0;
  const atRiskUnits = units?.filter(u => u.status === 'AT_RISK' || u.status === 'EXCURSION').length ?? 0;

  const kpis = [
    {
      icon: Wifi,
      label: 'Total Units',
      value: totalUnits,
      color: 'text-blue-400',
      bg: 'bg-blue-500/10',
      border: 'border-blue-500/20',
      loading: unitsLoading,
    },
    {
      icon: AlertTriangle,
      label: 'Open Alerts',
      value: openAlerts,
      color: 'text-orange-400',
      bg: 'bg-orange-500/10',
      border: 'border-orange-500/20',
      loading: alertsLoading,
    },
    {
      icon: TrendingUp,
      label: 'Active Excursions',
      value: activeExcursions,
      color: 'text-rose-400',
      bg: 'bg-rose-500/10',
      border: 'border-rose-500/20',
      loading: excursionsLoading,
    },
    {
      icon: Activity,
      label: 'Units At Risk',
      value: atRiskUnits,
      color: 'text-purple-400',
      bg: 'bg-purple-500/10',
      border: 'border-purple-500/20',
      loading: unitsLoading,
    },
  ] as const;

  const statusGroups = [
    { status: 'ok' as UnitStatus, label: 'Nominal', Icon: CheckCircle, color: 'text-green-400', count: units?.filter(u => u.status === 'ok').length ?? 0 },
    { status: 'AT_RISK' as UnitStatus, label: 'At Risk', Icon: AlertTriangle, color: 'text-amber-400', count: units?.filter(u => u.status === 'AT_RISK').length ?? 0 },
    { status: 'EXCURSION' as UnitStatus, label: 'Excursion', Icon: XCircle, color: 'text-red-400', count: units?.filter(u => u.status === 'EXCURSION').length ?? 0 },
    { status: 'OFFLINE' as UnitStatus, label: 'Offline', Icon: WifiOff, color: 'text-slate-500', count: units?.filter(u => u.status === 'OFFLINE').length ?? 0 },
  ];

  const lastUpdated = dataUpdatedAt ? new Date(dataUpdatedAt) : null;

  return (
    <div className="p-4 sm:p-6 lg:p-8 animate-fade-in">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          <h2 className="text-xl font-bold text-white">Overview</h2>
          {lastUpdated && (
            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
              <Clock className="w-3 h-3" />
              Last updated {lastUpdated.toLocaleTimeString()}
            </p>
          )}
        </div>
        <button
          onClick={() => refetch()}
          disabled={unitsLoading}
          className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${unitsLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {kpis.map(kpi => (
          kpi.loading ? (
            <KpiSkeleton key={kpi.label} />
          ) : (
            <div
              key={kpi.label}
              className={`bg-slate-900 border border-white/5 rounded-2xl p-5`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className={`w-10 h-10 ${kpi.bg} rounded-xl flex items-center justify-center`}>
                  <kpi.icon className={`w-5 h-5 ${kpi.color}`} />
                </div>
              </div>
              <div className="text-3xl font-bold text-white mb-0.5">
                <AnimatedNumber value={kpi.value} />
              </div>
              <div className="text-sm text-slate-500">{kpi.label}</div>
            </div>
          )
        ))}
      </div>

      {/* Status summary bar */}
      {!unitsLoading && units && units.length > 0 && (
        <div className="bg-slate-900 border border-white/5 rounded-2xl p-4 mb-6">
          <div className="grid grid-cols-4 divide-x divide-white/5">
            {statusGroups.map(g => (
              <div key={g.status} className="text-center px-4 first:pl-0 last:pr-0">
                <g.Icon className={`w-5 h-5 ${g.color} mx-auto mb-1`} />
                <div className="text-xl font-bold text-white">{g.count}</div>
                <div className="text-xs text-slate-500">{g.label}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Units grid */}
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-base font-semibold text-white">
          Cold Units
          {totalUnits > 0 && <span className="ml-2 text-sm text-slate-500">({totalUnits})</span>}
        </h3>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
          Auto-refreshes every 15s
        </div>
      </div>

      {unitsLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : !units || units.length === 0 ? (
        <div className="bg-slate-900 border border-white/5 rounded-2xl p-16 text-center">
          <div className="w-16 h-16 rounded-2xl bg-slate-800 flex items-center justify-center mx-auto mb-4">
            <Factory className="w-8 h-8 text-slate-600" />
          </div>
          <h3 className="text-white font-semibold mb-2">No units found</h3>
          <p className="text-slate-500 text-sm">
            Cold units will appear here once connected.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-slide-up">
          {units.map(unit => <UnitCard key={unit.id} unit={unit} />)}
        </div>
      )}

      {/* Type legend */}
      <div className="mt-6 flex flex-wrap gap-4 text-xs text-slate-500">
        {[
          { icon: '❄️', label: 'Freezer' },
          { icon: '🌡️', label: 'Refrigerator' },
          { icon: '🚛', label: 'Truck' },
          { icon: '🏭', label: 'Room' },
        ].map(item => (
          <span key={item.label} className="flex items-center gap-1.5">
            <span>{item.icon}</span>
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}
