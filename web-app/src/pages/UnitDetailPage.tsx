import { useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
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
  TrendingUp,
  Target,
  Zap,
} from 'lucide-react';
import { fetchUnit, fetchReadings, fetchPrediction } from '../api/units';
import type { UnitStatus } from '../types';

// ─── Status helpers ───────────────────────────────────────────────────────────
function statusConfig(status: UnitStatus) {
  const map: Record<UnitStatus, { label: string; classes: string; dot: string }> = {
    ok: { label: 'OK', classes: 'bg-green-500/15 text-green-400 border-green-500/20', dot: 'bg-green-400' },
    AT_RISK: { label: 'At Risk', classes: 'bg-amber-500/15 text-amber-400 border-amber-500/20', dot: 'bg-amber-400' },
    EXCURSION: { label: 'Excursion', classes: 'bg-red-500/15 text-red-400 border-red-500/20', dot: 'bg-red-400' },
    OFFLINE: { label: 'Offline', classes: 'bg-slate-600/40 text-slate-400 border-slate-600/40', dot: 'bg-slate-500' },
  };
  return map[status] ?? map['ok'];
}

function StatusBadge({ status }: { status: UnitStatus }) {
  const cfg = statusConfig(status);
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-1 rounded-full border ${cfg.classes}`}>
      <span className={`w-2 h-2 rounded-full ${cfg.dot} animate-pulse`} />
      {cfg.label}
    </span>
  );
}

// ─── Custom tooltip ───────────────────────────────────────────────────────────
interface TooltipProps {
  active?: boolean;
  payload?: Array<{ value: number; dataKey: string }>;
  label?: string;
}

function ChartTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-800 border border-slate-700 rounded-xl p-3 shadow-xl">
      <p className="text-xs text-slate-400 mb-1">{label}</p>
      {payload.map(p => (
        <p key={p.dataKey} className="text-sm font-semibold text-white">
          {p.value.toFixed(1)} °C
        </p>
      ))}
    </div>
  );
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────
function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse bg-slate-800 rounded ${className}`} />;
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function UnitDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const unitId = Number(id);

  const { data: unit, isLoading: unitLoading } = useQuery({
    queryKey: ['unit', unitId],
    queryFn: () => fetchUnit(unitId),
    enabled: !!id,
  });

  // Fetch last 6h of readings
  const since6h = useMemo(() => {
    const d = new Date();
    d.setHours(d.getHours() - 6);
    return d.toISOString();
  }, []);

  const { data: readings, isLoading: readingsLoading, refetch } = useQuery({
    queryKey: ['readings', unitId, since6h],
    queryFn: () => fetchReadings(unitId, since6h, 200),
    enabled: !!id,
    refetchInterval: 60_000,
  });

  const { data: predictions, isLoading: predLoading } = useQuery({
    queryKey: ['predictions', unitId],
    queryFn: () => fetchPrediction(unitId),
    enabled: !!id,
    refetchInterval: 120_000,
  });

  // Transform readings for chart
  const chartData = useMemo(() => {
    if (!readings) return [];
    return readings
      .slice()
      .sort((a, b) => a.id.ts - b.id.ts)
      .map(r => ({
        time: new Date(r.id.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        temp: r.temperature,
      }));
  }, [readings]);

  const latestReading = readings && readings.length > 0
    ? readings.reduce((a, b) => a.id.ts > b.id.ts ? a : b)
    : null;

  const latestPrediction = predictions && predictions.length > 0
    ? predictions[0]
    : null;

  // Temperature color based on target
  function tempColor(temp: number, target: number | null) {
    if (!target) return 'text-white';
    const diff = Math.abs(temp - target);
    if (diff < 2) return 'text-green-400';
    if (diff < 5) return 'text-amber-400';
    return 'text-red-400';
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 animate-fade-in">
      {/* Back + header */}
      <div className="mb-6">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </button>

        {unitLoading ? (
          <div className="bg-slate-900 border border-white/5 rounded-2xl p-6">
            <Skeleton className="h-7 w-48 mb-2" />
            <Skeleton className="h-4 w-32 mb-4" />
            <div className="flex gap-3">
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-6 w-24" />
            </div>
          </div>
        ) : unit ? (
          <div className="bg-slate-900 border border-white/5 rounded-2xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-white mb-1">{unit.name}</h2>
                <p className="text-slate-400 text-sm mb-3">
                  {unit.unitCode} · {unit.unitType}
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <StatusBadge status={unit.status} />
                  <span className="flex items-center gap-1.5 text-sm text-slate-400">
                    <MapPin className="w-3.5 h-3.5" />
                    {unit.site?.name ?? '—'}
                  </span>
                  {unit.targetTemp !== null && (
                    <span className="flex items-center gap-1.5 text-sm text-slate-400">
                      <Target className="w-3.5 h-3.5" />
                      Target: {unit.targetTemp}°C
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={() => refetch()}
                className="self-start flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors"
              >
                <RefreshCw className={`w-4 h-4 ${readingsLoading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-slate-900 border border-white/5 rounded-2xl p-6 text-center text-slate-500">
            Unit not found.
          </div>
        )}
      </div>

      {/* Grid: chart + side cards */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-4">
        {/* Temperature chart */}
        <div className="xl:col-span-2 bg-slate-900 border border-white/5 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-blue-400" />
              Temperature — Last 6 Hours
            </h3>
            {readings && (
              <span className="text-xs text-slate-500">{readings.length} readings</span>
            )}
          </div>

          {readingsLoading ? (
            <Skeleton className="h-56 w-full" />
          ) : chartData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-slate-600 text-sm">
              No data available
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis
                  dataKey="time"
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={v => `${v}°`}
                />
                {unit?.targetTemp !== null && unit?.targetTemp !== undefined && (
                  <ReferenceLine
                    y={unit.targetTemp}
                    stroke="#3b82f6"
                    strokeDasharray="4 4"
                    strokeOpacity={0.5}
                    label={{ value: 'Target', fill: '#3b82f6', fontSize: 11 }}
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
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Side cards */}
        <div className="flex flex-col gap-4">
          {/* Latest reading */}
          <div className="bg-slate-900 border border-white/5 rounded-2xl p-5 flex-1">
            <h3 className="text-sm font-semibold text-slate-400 mb-4 flex items-center gap-2">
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
                  <Thermometer className="w-5 h-5 text-blue-400 mb-1" />
                  <span className={`text-4xl font-bold ${tempColor(latestReading.temperature, unit?.targetTemp ?? null)}`}>
                    {latestReading.temperature.toFixed(1)}
                  </span>
                  <span className="text-lg text-slate-400 mb-1">°C</span>
                </div>

                <div className="flex items-center gap-2 text-sm text-slate-400">
                  <Droplets className="w-4 h-4 text-cyan-400" />
                  <span className="text-cyan-300 font-semibold">{latestReading.humidity.toFixed(0)}%</span>
                  <span>humidity</span>
                </div>

                {unit?.targetTemp !== null && unit?.targetTemp !== undefined && (
                  <div className="mt-3 pt-3 border-t border-white/5">
                    <p className="text-xs text-slate-500 mb-1">vs Target</p>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            Math.abs(latestReading.temperature - unit.targetTemp) < 2 ? 'bg-green-500' :
                            Math.abs(latestReading.temperature - unit.targetTemp) < 5 ? 'bg-amber-500' : 'bg-red-500'
                          }`}
                          style={{ width: `${Math.min(100, (1 - Math.abs(latestReading.temperature - unit.targetTemp) / 10) * 100)}%` }}
                        />
                      </div>
                      <span className={`text-xs font-semibold ${tempColor(latestReading.temperature, unit.targetTemp)}`}>
                        {latestReading.temperature > unit.targetTemp ? '+' : ''}{(latestReading.temperature - unit.targetTemp).toFixed(1)}°
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-slate-600 text-sm">No readings available</p>
            )}
          </div>

          {/* AI Prediction */}
          <div className="bg-slate-900 border border-white/5 rounded-2xl p-5 flex-1">
            <h3 className="text-sm font-semibold text-slate-400 mb-4 flex items-center gap-2">
              <Zap className="w-4 h-4 text-purple-400" />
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
                  <span className="text-3xl font-bold text-purple-300">
                    {latestPrediction.predictedTemp.toFixed(1)}
                  </span>
                  <span className="text-lg text-slate-400 mb-0.5">°C</span>
                </div>

                <div className="mb-1 flex justify-between text-xs text-slate-500">
                  <span>Confidence</span>
                  <span className="text-purple-300 font-semibold">{Math.round(latestPrediction.confidence * 100)}%</span>
                </div>
                <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-purple-600 to-purple-400 rounded-full transition-all duration-700"
                    style={{ width: `${Math.round(latestPrediction.confidence * 100)}%` }}
                  />
                </div>
                <p className="text-xs text-slate-600 mt-2">
                  Predicted at {new Date(latestPrediction.predictedAt).toLocaleTimeString()}
                </p>
              </div>
            ) : (
              <p className="text-slate-600 text-sm">No predictions available</p>
            )}
          </div>
        </div>
      </div>

      {/* Target range */}
      {unit?.targetTemp !== null && unit?.targetTemp !== undefined && (
        <div className="bg-slate-900 border border-white/5 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-slate-400 mb-3 flex items-center gap-2">
            <Target className="w-4 h-4 text-blue-400" />
            Target Range
          </h3>
          <div className="flex items-center gap-6 flex-wrap">
            <div>
              <p className="text-xs text-slate-500 mb-0.5">Target Temperature</p>
              <p className="text-xl font-bold text-white">{unit.targetTemp}°C</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-0.5">Safe Range</p>
              <p className="text-xl font-bold text-green-400">
                {unit.targetTemp - 2}°C – {unit.targetTemp + 2}°C
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-0.5">Warning Range</p>
              <p className="text-xl font-bold text-amber-400">
                {unit.targetTemp - 5}°C – {unit.targetTemp + 5}°C
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
