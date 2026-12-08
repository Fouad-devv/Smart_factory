import { useMemo, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';
import {
  ArrowLeft,
  Thermometer,
  Droplets,
  Activity,
  MapPin,
  RefreshCw,
  Trash2,
  TrendingUp,
  Target,
  Zap,
  Clock,
  Package,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useKeycloak } from '../auth/KeycloakContext';
import type { ColdUnit } from '../types';
import { activateUnit, deleteUnit, fetchUnitSensors, fetchUnit, fetchReadings, fetchPrediction } from '../api/units';
import { fetchLotsByUnit } from '../api/lots';
import { StatusPill } from '../components/ui/StatusPill';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { formatAxisTime, formatAbsolute, fromNow } from '../lib/dates';
import { formatTargetTemp } from '../lib/unitHelpers';
import { cn } from '../lib/cn';
import { useTheme } from '../context/ThemeContext';

type Range = '1h' | '6h' | '24h';
const RANGE_HOURS: Record<Range, number> = { '1h': 1, '6h': 6, '24h': 24 };

interface TooltipProps {
  active?: boolean;
  payload?: Array<{ value: number; dataKey: string; payload?: { time: string } }>;
  label?: string;
}

function ChartTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 shadow-xl">
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">{label}</p>
      {payload.map(p => (
        <p key={p.dataKey} className="text-sm font-semibold text-slate-900 dark:text-white">
          {typeof p.value === 'number' ? `${p.value.toFixed(1)} °C` : '—'}
        </p>
      ))}
    </div>
  );
}

function tempColor(temp: number, target: number | null): string {
  if (target === null) return 'text-slate-900 dark:text-white';
  const diff = Math.abs(temp - target);
  if (diff < 2) return 'text-emerald-600 dark:text-emerald-400';
  if (diff < 5) return 'text-amber-600 dark:text-amber-400';
  return 'text-red-600 dark:text-red-400';
}

export default function UnitDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { resolvedTheme } = useTheme();
  const [range, setRange] = useState<Range>('6h');

  const unitId = Number(id);
  const { user } = useKeycloak();
  const isAdmin = user?.roles.includes('ADMIN');
  const queryClient = useQueryClient();

  const { data: unit, isLoading: unitLoading } = useQuery({
    queryKey: ['unit', unitId],
    queryFn: () => fetchUnit(unitId),
    enabled: !!id,
    refetchInterval: query => query.state.data?.status === 'OFFLINE' ? 5000 : 30_000,
  });

  const { data: sensors } = useQuery({
    queryKey: ['unit-sensors', unitId],
    queryFn: () => fetchUnitSensors(unitId),
    enabled: !!isAdmin && unit?.status === 'OFFLINE',
    refetchInterval: unit?.status === 'OFFLINE' ? 5000 : false,
  });
  const activate = useMutation({
    mutationFn: activateUnit,
    onSuccess: () => toast.success('Sensor created. Waiting for its first reading.'),
    onError: () => toast.error('Activation failed. Refresh the unit and try again.'),
    onSettled: (_data, _error, id) => queryClient.invalidateQueries({ queryKey: ['unit-sensors', id] }),
  });
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const remove = useMutation({
    mutationFn: deleteUnit,
    onSuccess: (_result, deletedId) => {
      queryClient.setQueryData<ColdUnit[]>(['units'], units => units?.filter(item => item.id !== deletedId));
      for (const key of ['unit', 'unit-sensors', 'unit-latest', 'readings', 'predictions']) {
        queryClient.removeQueries({ queryKey: [key, deletedId] });
      }
      for (const key of ['units', 'admin-users', 'audit']) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      toast.success('Unit deleted');
      navigate('/units', { replace: true });
    },
  });
  const waitingForReading = unit?.status === 'OFFLINE' && sensors?.some(s => s.simulatorManaged && !s.lastEvent);

  const since = useMemo(() => {
    const d = new Date();
    d.setHours(d.getHours() - RANGE_HOURS[range]);
    return d.toISOString();
  }, [range]);

  const { data: readings, isLoading: readingsLoading, refetch } = useQuery({
    queryKey: ['readings', unitId, since],
    queryFn: () => fetchReadings(unitId, since, 500),
    enabled: !!id,
    refetchInterval: query => query.state.data?.length === 0 ? 5000 : 60_000,
  });

  const { data: predictions, isLoading: predLoading } = useQuery({
    queryKey: ['predictions', unitId],
    queryFn: () => fetchPrediction(unitId),
    enabled: !!id,
    refetchInterval: 120_000,
  });

  const { data: lots, isLoading: lotsLoading } = useQuery({
    queryKey: ['unit-lots', unitId],
    queryFn: () => fetchLotsByUnit(unitId),
    enabled: !!id,
    refetchInterval: 300_000,
    staleTime: 60_000,
  });

  const chartData = useMemo(() => {
    if (!readings) return [];
    return readings
      .slice()
      .reverse()
      .map(r => ({
        time: formatAxisTime(r.ts),
        temp: r.temperature,
      }));
  }, [readings]);

  const latestReading = readings?.[0];

  const latestPrediction =
    predictions && predictions.length > 0 ? predictions[0] : null;

  const confidencePct = latestPrediction
    ? Math.round(latestPrediction.confidence * 100)
    : 0;

  const confidenceColor =
    confidencePct >= 80
      ? 'from-emerald-600 to-emerald-400'
      : confidencePct >= 50
        ? 'from-amber-600 to-amber-400'
        : 'from-red-600 to-red-400';

  const gridStroke = resolvedTheme === 'dark' ? '#1e293b' : '#e2e8f0';
  const axisTick = resolvedTheme === 'dark' ? '#64748b' : '#94a3b8';

  return (
    <div>
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors mb-4"
      >
        <ArrowLeft className="w-4 h-4" />
        Back
      </button>

      {unitLoading ? (
        <div className="surface rounded-2xl p-6 mb-6">
          <Skeleton className="h-7 w-48 mb-2" />
          <Skeleton className="h-4 w-32 mb-4" />
          <div className="flex gap-3">
            <Skeleton className="h-6 w-20 rounded-full" />
            <Skeleton className="h-6 w-24" />
          </div>
        </div>
      ) : unit ? (
        <div className="surface rounded-2xl p-6 mb-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-1">
                {unit.name}
              </h2>
              <p className="text-slate-500 dark:text-slate-400 text-sm mb-3">
                {unit.unitCode} · {unit.unitType}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <StatusPill status={unit.status} size="md" />
                <span className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
                  <MapPin className="w-3.5 h-3.5" />
                  {unit.site?.name ?? '—'}
                </span>
                {unit.targetTemp !== null && (
                  <span className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
                    <Target className="w-3.5 h-3.5" />
                    Target: {formatTargetTemp(unit.targetTemp)}
                  </span>
                )}
                {latestReading && (
                  <span className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
                    <Clock className="w-3.5 h-3.5" />
                    Updated {fromNow(latestReading.ts)}
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-start gap-4">
              {isAdmin && unit.status === 'OFFLINE' && sensors?.length === 0 && (
                <div>
                  <button
                    type="button"
                    disabled={activate.isPending}
                    onClick={() => activate.mutate(unitId)}
                    className="btn-primary disabled:opacity-60"
                  >
                    {activate.isPending ? 'Activating…' : 'Activate unit'}
                  </button>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Creates a simulated temperature and humidity sensor.</p>
                </div>
              )}
              {isAdmin && waitingForReading && (
                <p role="status" className="text-sm text-slate-500 dark:text-slate-400">Waiting for the first sensor reading…</p>
              )}
              {isAdmin && (
                <>
                  <button type="button" disabled={activate.isPending}
                    onClick={() => { remove.reset(); deleteDialog.current?.showModal(); }}
                    className="flex items-center gap-2 text-sm text-red-600 hover:underline dark:text-red-400">
                    <Trash2 className="h-4 w-4" /> Delete unit
                  </button>
                  <dialog ref={deleteDialog} aria-labelledby="delete-unit-title" aria-describedby="delete-unit-description"
                    onCancel={event => { if (remove.isPending) event.preventDefault(); }}
                    className="surface m-auto w-[min(28rem,94vw)] rounded-2xl p-6 backdrop:bg-black/50 dark:text-white">
                    <h2 id="delete-unit-title" className="text-lg font-bold">Delete {unit.name} ({unit.unitCode})?</h2>
                    <p id="delete-unit-description" className="my-4 text-sm">
                      Monitoring will stop and user assignments will be removed. Past readings and audit history will be kept.
                      This unit code cannot be reused.
                    </p>
                    {remove.isError && <p role="alert" className="mb-4 text-sm text-red-600">Could not confirm deletion. Check the Units list before retrying.</p>}
                    <div className="flex justify-end gap-3">
                      <button type="button" autoFocus disabled={remove.isPending} className="btn-secondary"
                        onClick={() => deleteDialog.current?.close()}>Cancel</button>
                      <button type="button" disabled={remove.isPending} onClick={() => remove.mutate(unitId)}
                        className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">
                        {remove.isPending ? 'Deleting…' : 'Delete unit'}
                      </button>
                    </div>
                  </dialog>
                </>
              )}
              <button
                onClick={() => refetch()}
                className="self-start flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <RefreshCw className={cn('w-4 h-4', readingsLoading && 'animate-spin')} />
                Refresh
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="surface rounded-2xl p-6 text-center text-slate-500">Unit not found.</div>
      )}

      {/* Grid: chart + side cards */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-4">
        {/* Chart */}
        <div className="xl:col-span-2 surface rounded-2xl p-5">
          <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-blue-500" />
              Temperature
            </h3>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-white/10 rounded-lg p-0.5">
                {(['1h', '6h', '24h'] as Range[]).map(r => (
                  <button
                    key={r}
                    onClick={() => setRange(r)}
                    className={cn(
                      'text-xs font-semibold px-3 py-1 rounded-md transition-colors',
                      range === r
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    )}
                  >
                    {r}
                  </button>
                ))}
              </div>
              {readings && (
                <span className="text-xs text-slate-500 dark:text-slate-500">
                  {readings.length} pts
                </span>
              )}
            </div>
          </div>

          {readingsLoading ? (
            <Skeleton className="h-56 w-full" />
          ) : chartData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-slate-500 text-sm">
              No data available for this range
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="time"
                  tick={{ fill: axisTick, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={30}
                />
                <YAxis
                  tick={{ fill: axisTick, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={v => `${v}°`}
                  domain={['auto', 'auto']}
                />
                {unit?.targetTemp !== null && unit?.targetTemp !== undefined && (
                  <ReferenceLine
                    y={unit.targetTemp}
                    stroke="#3b82f6"
                    strokeDasharray="4 4"
                    strokeOpacity={0.6}
                    label={{ value: 'Target', fill: '#3b82f6', fontSize: 11, position: 'insideTopRight' }}
                  />
                )}
                <Tooltip content={<ChartTooltip />} />
                <Line
                  type="monotone"
                  dataKey="temp"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, fill: '#3b82f6', strokeWidth: 0 }}
                  isAnimationActive
                  animationDuration={500}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Side cards */}
        <div className="flex flex-col gap-4">
          {/* Latest reading */}
          <div className="surface rounded-2xl p-5 flex-1">
            <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-400 mb-4 flex items-center gap-2">
              <Activity className="w-4 h-4" />
              Latest Reading
            </h3>
            {readingsLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-28" />
                <Skeleton className="h-6 w-20" />
              </div>
            ) : latestReading ? (
              <div>
                <div className="flex items-end gap-1 mb-3">
                  <Thermometer className="w-5 h-5 text-blue-500 mb-1" />
                  <span
                    className={cn(
                      'text-4xl font-bold',
                      tempColor(latestReading.temperature, unit?.targetTemp ?? null)
                    )}
                  >
                    {latestReading.temperature.toFixed(1)}
                  </span>
                  <span className="text-lg text-slate-500 dark:text-slate-400 mb-1">°C</span>
                </div>

                <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                  <Droplets className="w-4 h-4 text-cyan-500" />
                  <span className="text-cyan-700 dark:text-cyan-300 font-semibold">
                    {latestReading.humidity.toFixed(0)}%
                  </span>
                  <span>humidity</span>
                </div>

                {unit?.targetTemp !== null && unit?.targetTemp !== undefined && (
                  <div className="mt-3 pt-3 border-t border-slate-200 dark:border-white/5">
                    <p className="text-xs text-slate-500 dark:text-slate-500 mb-1">vs Target</p>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            Math.abs(latestReading.temperature - unit.targetTemp) < 2
                              ? 'bg-emerald-500'
                              : Math.abs(latestReading.temperature - unit.targetTemp) < 5
                                ? 'bg-amber-500'
                                : 'bg-red-500'
                          )}
                          style={{
                            width: `${Math.min(
                              100,
                              (1 - Math.abs(latestReading.temperature - unit.targetTemp) / 10) * 100
                            )}%`,
                          }}
                        />
                      </div>
                      <span
                        className={cn(
                          'text-xs font-semibold',
                          tempColor(latestReading.temperature, unit.targetTemp)
                        )}
                      >
                        {latestReading.temperature > unit.targetTemp ? '+' : ''}
                        {(latestReading.temperature - unit.targetTemp).toFixed(1)}°
                      </span>
                    </div>
                  </div>
                )}
                <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-500">
                  {formatAbsolute(latestReading.ts)}
                </p>
              </div>
            ) : (
              <EmptyState icon={Thermometer} title="No readings" description="No sensor data in this range." />
            )}
          </div>

          {/* AI Prediction */}
          <div className="surface rounded-2xl p-5 flex-1">
            <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-400 mb-4 flex items-center gap-2">
              <Zap className="w-4 h-4 text-purple-500" />
              AI Prediction (30 min)
            </h3>
            {predLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-28" />
                <Skeleton className="h-3 w-full rounded-full" />
              </div>
            ) : latestPrediction ? (
              <div>
                <div className="flex items-end gap-1 mb-4">
                  <span className="text-3xl font-bold text-purple-700 dark:text-purple-300">
                    {latestPrediction.predictedTemp.toFixed(1)}
                  </span>
                  <span className="text-lg text-slate-500 dark:text-slate-400 mb-0.5">°C</span>
                </div>

                <div className="mb-1 flex justify-between text-xs text-slate-500 dark:text-slate-500">
                  <span>Confidence</span>
                  <span className="text-purple-700 dark:text-purple-300 font-semibold">
                    {confidencePct}%
                  </span>
                </div>
                <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      'h-full rounded-full bg-gradient-to-r transition-all duration-700',
                      confidenceColor
                    )}
                    style={{ width: `${confidencePct}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-500 mt-2">
                  Predicted at {formatAbsolute(latestPrediction.predictedAt)}
                </p>
              </div>
            ) : (
              <EmptyState
                icon={Zap}
                title="No predictions"
                description="AI predictions will appear once the model has enough data."
              />
            )}
          </div>
        </div>
      </div>

      {/* Target range */}
      {unit?.targetTemp !== null && unit?.targetTemp !== undefined && (
        <div className="surface rounded-2xl p-5 mb-4">
          <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-400 mb-3 flex items-center gap-2">
            <Target className="w-4 h-4 text-blue-500" />
            Target Range
          </h3>
          <div className="flex items-center gap-6 flex-wrap">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-500 mb-0.5">Target Temperature</p>
              <p className="text-xl font-bold text-slate-900 dark:text-white">
                {formatTargetTemp(unit.targetTemp)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-500 mb-0.5">Safe Range</p>
              <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                {formatTargetTemp(unit.targetTemp - 2)} – {formatTargetTemp(unit.targetTemp + 2)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-500 mb-0.5">Warning Range</p>
              <p className="text-xl font-bold text-amber-600 dark:text-amber-400">
                {formatTargetTemp(unit.targetTemp - 5)} – {formatTargetTemp(unit.targetTemp + 5)}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Stock lots in this unit */}
      <div className="surface rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-400 mb-4 flex items-center gap-2">
          <Package className="w-4 h-4 text-indigo-500" />
          Stock in this unit
          {lots && lots.length > 0 && (
            <span className="ml-auto text-xs font-medium bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-full">
              {lots.length} lot{lots.length !== 1 ? 's' : ''}
            </span>
          )}
        </h3>

        {lotsLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map(i => <Skeleton key={i} className="h-10 w-full rounded-xl" />)}
          </div>
        ) : !lots || lots.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No stock"
            description="No lots are currently stored in this unit."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-white/5">
                  <th className="text-left pb-2 font-medium">Lot</th>
                  <th className="text-left pb-2 font-medium">Product</th>
                  <th className="text-left pb-2 font-medium hidden sm:table-cell">Expiry</th>
                  <th className="text-left pb-2 font-medium hidden md:table-cell">Excursions</th>
                  <th className="text-left pb-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {lots.map(lot => (
                  <tr key={lot.id} className="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors">
                    <td className="py-2.5 pr-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                      {lot.name}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700 dark:text-slate-300">
                      {lot.productName}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-500 dark:text-slate-400 hidden sm:table-cell">
                      {lot.expirationDate
                        ? new Date(lot.expirationDate).toLocaleDateString()
                        : '—'}
                    </td>
                    <td className="py-2.5 pr-4 hidden md:table-cell">
                      {lot.excursionCount > 0 ? (
                        <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {lot.excursionCount}
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">0</span>
                      )}
                    </td>
                    <td className="py-2.5">
                      <QualityBadge status={lot.qualityStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function QualityBadge({ status }: { status: string }) {
  const cfg = {
    ok:        { label: 'OK',         cls: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400' },
    in_review: { label: 'Quarantine', cls: 'bg-amber-100  dark:bg-amber-900/30  text-amber-700  dark:text-amber-400'  },
    released:  { label: 'Released',   cls: 'bg-blue-100   dark:bg-blue-900/30   text-blue-700   dark:text-blue-400'   },
    rejected:  { label: 'Rejected',   cls: 'bg-red-100    dark:bg-red-900/30    text-red-700    dark:text-red-400'    },
  } as const;
  const { label, cls } = cfg[status as keyof typeof cfg] ?? { label: status, cls: 'bg-slate-100 text-slate-600' };
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full', cls)}>
      {status === 'released' && <CheckCircle2 className="w-3 h-3" />}
      {status === 'in_review' && <AlertTriangle className="w-3 h-3" />}
      {label}
    </span>
  );
}

