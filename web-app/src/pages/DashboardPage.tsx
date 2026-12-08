import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Wifi,
  AlertTriangle,
  TrendingUp,
  Activity,
  RefreshCw,
  Factory,
  Clock,
  Thermometer,
  BellRing,
  CheckCircle2,
  Snowflake,
  Truck,
  Warehouse,
  Box,
  ShieldAlert,
  PackageSearch,
} from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { fetchUnits, fetchReadings } from '../api/units';
import { fetchAlerts } from '../api/alerts';
import { fetchLotStats } from '../api/lots';
import type { ColdUnit, UnitStatus, Alert } from '../types';
import { StatusPill } from '../components/ui/StatusPill';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { statusConfig, unitTypeLucideIcon, formatTargetTemp, formatTemp, tempDeviationColor } from '../lib/unitHelpers';
import { fromNow, formatAbsolute, parseDate } from '../lib/dates';
import { cn } from '../lib/cn';

// ─── Animated counter ────────────────────────────────────────────────────────
function AnimatedNumber({ value, suffix = '' }: { value: number; suffix?: string }) {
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

  return <span>{display}{suffix}</span>;
}

// ─── KPI card ────────────────────────────────────────────────────────────────
interface KpiProps {
  icon: React.ElementType;
  label: string;
  value: number;
  suffix?: string;
  iconColor: string;
  iconBg: string;
  accent: string;
  loading: boolean;
}

function KpiCard({ icon: Icon, label, value, suffix, iconColor, iconBg, accent, loading }: KpiProps) {
  if (loading) {
    return (
      <div className="surface rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <Skeleton className="w-10 h-10 rounded-xl" />
        </div>
        <Skeleton className="h-8 w-14 mb-1" />
        <Skeleton className="h-3 w-24" />
      </div>
    );
  }
  return (
    <div className={cn('surface rounded-2xl p-5 relative overflow-hidden')}>
      <div className="flex items-center justify-between mb-3">
        <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', iconBg)}>
          <Icon className={cn('w-5 h-5', iconColor)} />
        </div>
      </div>
      <div className="text-3xl font-bold text-slate-900 dark:text-white mb-0.5">
        <AnimatedNumber value={value} suffix={suffix} />
      </div>
      <div className="text-sm text-slate-500 dark:text-slate-400">{label}</div>
      <div className={cn('absolute bottom-0 inset-x-0 h-0.5', accent)} />
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const LUCIDE_UNIT_ICONS: Record<string, any> = {
  Snowflake, Thermometer, Truck, Warehouse, Box,
};

// ─── Unit card ───────────────────────────────────────────────────────────────
function UnitCard({ unit }: { unit: ColdUnit }) {
  const navigate = useNavigate();
  const cfg = statusConfig(unit.status);

  const since15m = useMemo(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - 15);
    return d.toISOString();
  }, []);

  const { data: readings } = useQuery({
    queryKey: ['unit-latest', unit.id],
    queryFn: () => fetchReadings(unit.id, since15m, 10),
    refetchInterval: 60_000,
  });

  const latestReading = readings && readings.length > 0
    ? readings.reduce((a, b) => (a.ts > b.ts ? a : b))
    : null;

  const latestTemp = latestReading?.temperature ?? null;
  const latestTs = latestReading?.ts ?? null;

  const UnitIcon = LUCIDE_UNIT_ICONS[unitTypeLucideIcon(unit.unitType)] ?? Box;

  return (
    <motion.button
      onClick={() => navigate(`/units/${unit.id}`)}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.99 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      className={cn(
        'w-full text-left surface border-t-2 rounded-2xl p-5 group cursor-pointer',
        cfg.accent
      )}
    >
      <div className="flex justify-between items-start mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <UnitIcon className="w-5 h-5 shrink-0 text-slate-400 dark:text-slate-500" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white leading-tight truncate max-w-[140px]" title={unit.name}>
              {unit.name}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-500 whitespace-nowrap">{unit.unitCode}</p>
          </div>
        </div>
        <StatusPill status={unit.status} />
      </div>

      <div className="flex items-end gap-1 mb-3">
        <Thermometer className="w-4 h-4 text-slate-400 dark:text-slate-500 mb-1 shrink-0" />
        <span className={cn('text-2xl font-bold', tempDeviationColor(latestTemp, unit.targetTemp))}>
          {formatTemp(latestTemp)}
        </span>
        {unit.targetTemp != null && (
          <span className="text-xs text-slate-400 dark:text-slate-500 mb-1 ml-1">
            / {formatTargetTemp(unit.targetTemp)}
          </span>
        )}
      </div>

      <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-white/5">
        <span className="text-xs text-slate-500 dark:text-slate-500 flex items-center gap-1">
          <Clock className="w-3 h-3" />
          {latestTs !== null ? fromNow(latestTs) : '—'}
        </span>
        <span className="text-xs text-blue-600 dark:text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity">
          Open detail →
        </span>
      </div>
    </motion.button>
  );
}

// ─── Status donut ────────────────────────────────────────────────────────────
interface DonutRow {
  name: string;
  value: number;
  color: string;
}

function StatusDonut({ units }: { units: ColdUnit[] }) {
  const data: DonutRow[] = useMemo(
    () => [
      {
        name: 'Nominal',
        value: units.filter(u => u.status === 'ok').length,
        color: '#10b981',
      },
      {
        name: 'At Risk',
        value: units.filter(u => u.status === 'AT_RISK').length,
        color: '#f59e0b',
      },
      {
        name: 'Excursion',
        value: units.filter(u => u.status === 'EXCURSION').length,
        color: '#ef4444',
      },
      {
        name: 'Offline',
        value: units.filter(u => u.status === 'OFFLINE').length,
        color: '#94a3b8',
      },
    ],
    [units]
  );

  const total = data.reduce((s, d) => s + d.value, 0);
  const nominalPct = total === 0 ? 0 : Math.round((data[0].value / total) * 100);

  return (
    <div className="surface rounded-2xl p-5">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          Fleet Status
        </h3>
        <span className="text-xs text-slate-500 dark:text-slate-500">{total} units</span>
      </div>

      <div className="relative h-[180px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius={55}
              outerRadius={78}
              startAngle={90}
              endAngle={-270}
              paddingAngle={2}
              stroke="transparent"
              isAnimationActive
              animationDuration={800}
            >
              {data.map((entry, i) => (
                <Cell key={i} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                background: 'rgba(15, 23, 42, 0.95)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: 12,
                color: '#fff',
                fontSize: 12,
              }}
              formatter={(value: number, name: string) => [`${value}`, name]}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <div className="text-3xl font-bold text-slate-900 dark:text-white">{nominalPct}%</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            In Range
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 mt-3">
        {data.map(d => (
          <div key={d.name} className="flex items-center gap-2 text-xs">
            <span className="w-2 h-2 rounded-full" style={{ background: d.color }} />
            <span className="text-slate-600 dark:text-slate-400 flex-1">{d.name}</span>
            <span className="font-semibold text-slate-900 dark:text-white">{d.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Risk ranking ────────────────────────────────────────────────────────────
function RiskRanking({ units }: { units: ColdUnit[] }) {
  const navigate = useNavigate();
  const ranked = useMemo(
    () =>
      [...units]
        .sort((a, b) => statusConfig(a.status).rank - statusConfig(b.status).rank)
        .slice(0, 6),
    [units]
  );

  const riskScore = (s: UnitStatus): number => {
    switch (s) {
      case 'EXCURSION':
        return 95;
      case 'AT_RISK':
        return 65;
      case 'OFFLINE':
        return 40;
      default:
        return 12;
    }
  };

  const riskColor = (s: UnitStatus): string => {
    switch (s) {
      case 'EXCURSION':
        return 'bg-red-500';
      case 'AT_RISK':
        return 'bg-amber-500';
      case 'OFFLINE':
        return 'bg-slate-400';
      default:
        return 'bg-emerald-500';
    }
  };

  return (
    <div className="surface rounded-2xl p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          AI Risk Ranking
        </h3>
        <span className="text-xs text-slate-500 dark:text-slate-500">Top 6</span>
      </div>
      {ranked.length === 0 ? (
        <div className="py-8 text-center text-sm text-slate-500">No units to rank</div>
      ) : (
        <ul className="space-y-3">
          {ranked.map((u, i) => {
            const score = riskScore(u.status);
            return (
              <motion.li
                key={u.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.04 }}
                className="flex items-center gap-3 cursor-pointer group"
                onClick={() => navigate(`/units/${u.id}`)}
              >
                <span className="text-xs font-bold text-slate-400 dark:text-slate-600 w-5">
                  {i + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-medium text-slate-900 dark:text-white truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                      {u.name}
                    </span>
                    <StatusPill status={u.status} />
                  </div>
                  <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${score}%` }}
                      transition={{ duration: 0.7, delay: i * 0.05 }}
                      className={cn('h-full rounded-full', riskColor(u.status))}
                    />
                  </div>
                </div>
              </motion.li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ─── Live alerts feed ────────────────────────────────────────────────────────
function AlertsFeed({ alerts, loading }: { alerts: Alert[]; loading: boolean }) {
  const navigate = useNavigate();

  const severityDot: Record<string, string> = {
    LOW: 'bg-emerald-500',
    MEDIUM: 'bg-amber-500',
    HIGH: 'bg-red-500',
    CRITICAL: 'bg-purple-500',
  };

  const last5 = useMemo(() => {
    return [...alerts]
      .sort((a, b) => {
        const ta = parseDate(a.ts)?.getTime() ?? 0;
        const tb = parseDate(b.ts)?.getTime() ?? 0;
        return tb - ta;
      })
      .slice(0, 5);
  }, [alerts]);

  return (
    <div className="surface rounded-2xl p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
          <BellRing className="w-4 h-4 text-blue-500" />
          Live Alerts
        </h3>
        <button
          onClick={() => navigate('/alerts')}
          className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
        >
          View all →
        </button>
      </div>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : last5.length === 0 ? (
        <div className="py-8 text-center">
          <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-2" />
          <p className="text-sm text-slate-500">No recent alerts</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {last5.map((a, i) => (
            <motion.li
              key={a.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="flex items-start gap-3 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
              onClick={() => navigate('/alerts')}
            >
              <span
                className={cn(
                  'mt-1.5 w-2 h-2 rounded-full shrink-0',
                  severityDot[a.severity] ?? 'bg-slate-400'
                )}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {a.unitCode ?? `Unit #${a.unitId}`}
                  </span>
                  <span className="text-[10px] uppercase font-semibold text-slate-400 dark:text-slate-500">
                    {a.severity}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{a.message}</p>
              </div>
              <span className="text-xs text-slate-400 dark:text-slate-500 shrink-0">
                {fromNow(a.ts)}
              </span>
            </motion.li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ─── Dashboard Page ──────────────────────────────────────────────────────────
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

  const { data: lotStats, isLoading: lotStatsLoading } = useQuery({
    queryKey: ['lot-stats'],
    queryFn: fetchLotStats,
    refetchInterval: 300_000,
    staleTime: 60_000,
  });

  const unitsList = units ?? [];
  const totalUnits = unitsList.length;
  const openAlerts = alerts?.length ?? 0;
  const openExcursions = unitsList.filter(u => u.status === 'EXCURSION').length;
  const atRiskUnits = unitsList.filter(u => u.status === 'AT_RISK').length;
  const okCount = unitsList.filter(u => u.status === 'ok').length;
  const timeInRange = totalUnits === 0 ? 0 : Math.round((okCount / totalUnits) * 100);

  const kpis = [
    {
      icon: Wifi,
      label: 'Total Units',
      value: totalUnits,
      iconColor: 'text-blue-600 dark:text-blue-400',
      iconBg: 'bg-blue-50 dark:bg-blue-500/10',
      accent: 'bg-blue-500/50',
      loading: unitsLoading,
    },
    {
      icon: Activity,
      label: 'Units Nominal',
      value: timeInRange,
      suffix: '%',
      iconColor: 'text-emerald-600 dark:text-emerald-400',
      iconBg: 'bg-emerald-50 dark:bg-emerald-500/10',
      accent: 'bg-emerald-500/50',
      loading: unitsLoading,
    },
    {
      icon: AlertTriangle,
      label: 'Open Alerts',
      value: openAlerts,
      iconColor: 'text-orange-600 dark:text-orange-400',
      iconBg: 'bg-orange-50 dark:bg-orange-500/10',
      accent: 'bg-orange-500/50',
      loading: alertsLoading,
    },
    {
      icon: TrendingUp,
      label: 'Open Excursions',
      value: openExcursions,
      iconColor: 'text-rose-600 dark:text-rose-400',
      iconBg: 'bg-rose-50 dark:bg-rose-500/10',
      accent: 'bg-rose-500/50',
      loading: unitsLoading,
    },
    {
      icon: ShieldAlert,
      label: 'Units at risk',
      value: atRiskUnits,
      iconColor: 'text-purple-600 dark:text-purple-400',
      iconBg: 'bg-purple-50 dark:bg-purple-500/10',
      accent: 'bg-purple-500/50',
      loading: unitsLoading,
    },
    {
      icon: PackageSearch,
      label: 'Lots quarantined',
      value: lotStats?.quarantined ?? 0,
      iconColor: 'text-amber-600 dark:text-amber-400',
      iconBg: 'bg-amber-50 dark:bg-amber-500/10',
      accent: 'bg-amber-500/50',
      loading: lotStatsLoading,
    },
  ] as const;

  return (
    <div>
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Overview</h2>
          {dataUpdatedAt > 0 && (
            <p className="text-xs text-slate-500 dark:text-slate-500 mt-0.5 flex items-center gap-1.5">
              <Clock className="w-3 h-3" />
              Last updated {formatAbsolute(dataUpdatedAt, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </p>
          )}
        </div>
        <button
          onClick={() => refetch()}
          disabled={unitsLoading}
          className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors disabled:opacity-50"
        >
          <RefreshCw className={cn('w-4 h-4', unitsLoading && 'animate-spin')} />
          Refresh
        </button>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mb-6">
        {kpis.map(k => (
          <KpiCard
            key={k.label}
            icon={k.icon}
            label={k.label}
            value={k.value}
            suffix={('suffix' in k ? k.suffix : undefined) as string | undefined}
            iconColor={k.iconColor}
            iconBg={k.iconBg}
            accent={k.accent}
            loading={k.loading}
          />
        ))}
      </div>

      {/* Top row: donut + risk ranking + alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        {unitsLoading ? (
          <Skeleton className="h-[320px] w-full rounded-2xl" />
        ) : (
          <StatusDonut units={unitsList} />
        )}
        {unitsLoading ? (
          <Skeleton className="h-[320px] w-full rounded-2xl" />
        ) : (
          <RiskRanking units={unitsList} />
        )}
        <AlertsFeed alerts={alerts ?? []} loading={alertsLoading} />
      </div>

      {/* Units grid */}
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
          Cold Units
          {totalUnits > 0 && (
            <span className="ml-2 text-sm font-normal text-slate-500 dark:text-slate-500">
              ({totalUnits})
            </span>
          )}
        </h3>
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-500">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          Auto-refresh every 15s
        </div>
      </div>

      {unitsLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-[180px] w-full rounded-2xl" />
          ))}
        </div>
      ) : unitsList.length === 0 ? (
        <div className="surface rounded-2xl">
          <EmptyState
            icon={Factory}
            title="No units found"
            description="Cold units will appear here once connected."
          />
        </div>
      ) : (
        <motion.div
          initial="hidden"
          animate="visible"
          variants={{
            hidden: {},
            visible: { transition: { staggerChildren: 0.04 } },
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
        >
          {unitsList.map(unit => (
            <motion.div
              key={unit.id}
              variants={{
                hidden: { opacity: 0, y: 8 },
                visible: { opacity: 1, y: 0 },
              }}
            >
              <UnitCard unit={unit} />
            </motion.div>
          ))}
        </motion.div>
      )}

      {/* Legend */}
      <div className="mt-6 flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-500">
        {[
          { Icon: Snowflake, label: 'Freezer' },
          { Icon: Thermometer, label: 'Refrigerator' },
          { Icon: Truck, label: 'Truck' },
          { Icon: Warehouse, label: 'Cold Room' },
        ].map(item => (
          <span key={item.label} className="flex items-center gap-1.5">
            <item.Icon className="w-3.5 h-3.5" />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}
