import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle,
  X,
  Clock,
  Zap,
  Shield,
  Filter,
} from 'lucide-react';
import { fetchAlerts, acknowledgeAlert } from '../api/alerts';
import { fetchUnits } from '../api/units';
import type { Alert, AlertSeverity } from '../types';
import { fromNow, formatAbsolute } from '../lib/dates';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { cn } from '../lib/cn';

const ALERT_TYPE_LABELS: Record<string, string> = {
  TEMPERATURE_EXCURSION: 'Temperature Excursion',
  PREDICTIVE: 'AI Prediction',
  OFFLINE: 'Sensor Offline',
  ANOMALY: 'Anomaly Detected',
};

function alertTypeLabel(type: string): string {
  return ALERT_TYPE_LABELS[type] ?? type.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
}

function severityConfig(s: AlertSeverity) {
  const map: Record<AlertSeverity, { label: string; pill: string; icon: React.ElementType; border: string; iconColor: string; iconBg: string }> = {
    LOW: {
      label: 'Low',
      pill: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20',
      icon: Shield,
      border: 'border-l-emerald-500/60',
      iconColor: 'text-emerald-600 dark:text-emerald-400',
      iconBg: 'bg-emerald-50 dark:bg-emerald-500/15',
    },
    MEDIUM: {
      label: 'Medium',
      pill: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/20',
      icon: AlertTriangle,
      border: 'border-l-amber-500/60',
      iconColor: 'text-amber-600 dark:text-amber-400',
      iconBg: 'bg-amber-50 dark:bg-amber-500/15',
    },
    HIGH: {
      label: 'High',
      pill: 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400 border-red-200 dark:border-red-500/20',
      icon: Zap,
      border: 'border-l-red-500/60',
      iconColor: 'text-red-600 dark:text-red-400',
      iconBg: 'bg-red-50 dark:bg-red-500/15',
    },
    CRITICAL: {
      label: 'Critical',
      pill: 'bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-200 dark:border-purple-500/20',
      icon: Zap,
      border: 'border-l-purple-500/60',
      iconColor: 'text-purple-600 dark:text-purple-400',
      iconBg: 'bg-purple-50 dark:bg-purple-500/15',
    },
  };
  return map[s] ?? map['MEDIUM'];
}

interface AlertCardProps {
  alert: Alert;
  unitName: string;
  onAcknowledge: (alert: Alert) => void;
}

function AlertCard({ alert, unitName, onAcknowledge }: AlertCardProps) {
  const cfg = severityConfig(alert.severity);
  const Icon = cfg.icon;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.2 }}
      className={cn(
        'surface border-l-2 rounded-2xl p-4 hover:border-slate-300 dark:hover:border-white/10 transition-colors',
        cfg.border
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div
            className={cn(
              'mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
              cfg.iconBg
            )}
          >
            <Icon className={cn('w-4 h-4', cfg.iconColor)} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {unitName}
              </span>
              <span className={cn('text-xs font-semibold px-2 py-0.5 rounded-full border', cfg.pill)}>
                {cfg.label}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-500">
                {alertTypeLabel(alert.alertType)}
              </span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-2 leading-relaxed">
              {alert.message}
            </p>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-500">
              <Clock className="w-3 h-3" />
              <span title={formatAbsolute(alert.ts)}>{fromNow(alert.ts)}</span>
            </div>
            {alert.acknowledged && alert.actionTaken && (
              <div className="mt-2 p-2 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 rounded-lg">
                <p className="text-xs text-emerald-700 dark:text-emerald-400">
                  <CheckCircle className="w-3 h-3 inline mr-1" />
                  {alert.actionTaken}
                </p>
              </div>
            )}
          </div>
        </div>

        {!alert.acknowledged && (
          <button
            onClick={() => onAcknowledge(alert)}
            className="shrink-0 text-xs font-medium px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-600/20 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20 hover:bg-blue-100 dark:hover:bg-blue-600/30 transition-colors"
          >
            Acknowledge
          </button>
        )}
      </div>
    </motion.div>
  );
}

interface AckModalProps {
  alert: Alert | null;
  unitName: string;
  onClose: () => void;
  onSubmit: (action: string) => void;
  loading: boolean;
}

function AckModal({ alert, unitName, onClose, onSubmit, loading }: AckModalProps) {
  const [action, setAction] = useState('');

  if (!alert) return null;

  const cfg = severityConfig(alert.severity);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 dark:bg-black/70 backdrop-blur-sm" onClick={onClose} />

      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.98 }}
        transition={{ duration: 0.18 }}
        className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl"
      >
        <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-white/5">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Acknowledge Alert</h3>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          <div className="surface-subtle rounded-xl p-3 mb-4">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">{unitName}</span>
              <span className={cn('text-xs font-semibold px-2 py-0.5 rounded-full border', cfg.pill)}>
                {cfg.label}
              </span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400">{alert.message}</p>
          </div>

          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
            Corrective action taken <span className="text-red-500">*</span>
          </label>
          <textarea
            value={action}
            onChange={e => setAction(e.target.value)}
            placeholder="Describe the corrective action taken..."
            rows={4}
            className="input resize-none"
          />
        </div>

        <div className="flex gap-3 p-5 pt-0">
          <button onClick={onClose} className="flex-1 btn-secondary py-2.5 text-sm">
            Cancel
          </button>
          <button
            onClick={() => onSubmit(action)}
            disabled={!action.trim() || loading}
            className="flex-1 btn-primary py-2.5 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <CheckCircle className="w-4 h-4" />
            )}
            Confirm
          </button>
        </div>
      </motion.div>
    </div>
  );
}

function AlertSkeleton() {
  return (
    <div className="surface rounded-2xl p-4">
      <div className="flex gap-3">
        <Skeleton className="w-8 h-8 rounded-lg shrink-0" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-3/4" />
        </div>
      </div>
    </div>
  );
}

const FILTERS: Array<{ label: string; value: string }> = [
  { label: 'All', value: 'ALL' },
  { label: 'Low', value: 'LOW' },
  { label: 'Medium', value: 'MEDIUM' },
  { label: 'High', value: 'HIGH' },
  { label: 'Critical', value: 'CRITICAL' },
];

type TabValue = 'OPEN' | 'ACK';

export default function AlertsPage() {
  const [tab, setTab]       = useState<TabValue>('OPEN');
  const [filter, setFilter] = useState<string>('ALL');
  const [ackTarget, setAckTarget] = useState<Alert | null>(null);

  const queryClient = useQueryClient();

  const { data: alerts, isLoading } = useQuery({
    queryKey: ['alerts', tab],
    queryFn: () => fetchAlerts(tab),
    refetchInterval: 15_000,
  });

  const { data: units } = useQuery({
    queryKey: ['units'],
    queryFn: fetchUnits,
  });

  const unitNameById = (id: number, fallback: string | null): string => {
    const unit = units?.find(u => u.id === id);
    return unit?.name ?? fallback ?? `Unit #${id}`;
  };

  const { mutate: ack, isPending: ackLoading } = useMutation({
    mutationFn: ({ id, action }: { id: number; action: string }) =>
      acknowledgeAlert(id, action),
    onMutate: async ({ id }) => {
      await queryClient.cancelQueries({ queryKey: ['alerts', 'OPEN'] });
      const previous = queryClient.getQueryData<Alert[]>(['alerts', 'OPEN']);
      queryClient.setQueryData<Alert[]>(['alerts', 'OPEN'], prev =>
        (prev ?? []).filter(a => a.id !== id)
      );
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(['alerts', 'OPEN'], ctx.previous);
      toast.error('Failed to acknowledge alert');
    },
    onSuccess: () => {
      toast.success('Alert acknowledged');
      setAckTarget(null);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts', 'OPEN'] });
      queryClient.invalidateQueries({ queryKey: ['alerts', 'ACK'] });
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
    },
  });

  const filtered = (alerts ?? []).filter(a => {
    if (filter === 'ALL') return true;
    return a.severity === filter;
  });

  const TABS: Array<{ label: string; value: TabValue }> = [
    { label: 'Open', value: 'OPEN' },
    { label: 'Acknowledged', value: 'ACK' },
  ];

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Alerts</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {tab === 'OPEN'
              ? (alerts?.length ?? 0) > 0
                ? `${alerts?.length} open ${alerts?.length === 1 ? 'alert' : 'alerts'} require attention`
                : 'All clear — no open alerts.'
              : `${alerts?.length ?? 0} acknowledged ${(alerts?.length ?? 0) === 1 ? 'alert' : 'alerts'}`}
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-500">
          <Filter className="w-4 h-4" />
          {alerts?.length ?? 0} total
        </div>
      </div>

      {/* Open / Acknowledged tabs */}
      <div className="flex gap-1 mb-4 surface p-1 rounded-xl w-fit">
        {TABS.map(t => (
          <button
            key={t.value}
            onClick={() => { setTab(t.value); setFilter('ALL'); }}
            className={cn(
              'text-sm font-semibold px-4 py-1.5 rounded-lg transition-colors',
              tab === t.value
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Severity filter chips */}
      <div className="flex gap-2 flex-wrap mb-6 surface p-1 rounded-xl w-fit">
        {FILTERS.map(f => {
          const count =
            f.value === 'ALL'
              ? alerts?.length ?? 0
              : alerts?.filter(a => a.severity === f.value).length ?? 0;

          const active = filter === f.value;
          const activeBg: Record<string, string> = {
            ALL: 'bg-slate-700 dark:bg-slate-700 text-white',
            LOW: 'bg-emerald-600 text-white',
            MEDIUM: 'bg-amber-600 text-white',
            HIGH: 'bg-red-600 text-white',
            CRITICAL: 'bg-purple-600 text-white',
          };

          return (
            <button
              key={f.value}
              onClick={() => setFilter(f.value)}
              className={cn(
                'text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors',
                active
                  ? activeBg[f.value]
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              )}
            >
              {f.label}
              {count > 0 && <span className="ml-1.5 opacity-80">({count})</span>}
            </button>
          );
        })}
      </div>

      {/* List */}
      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <AlertSkeleton key={i} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface rounded-2xl">
          <EmptyState
            icon={CheckCircle}
            title={tab === 'OPEN' ? 'All clear' : 'No acknowledged alerts'}
            description={
              tab === 'OPEN'
                ? filter === 'ALL' ? 'No open alerts at this time.' : `No ${filter.toLowerCase()} open alerts.`
                : filter === 'ALL' ? 'No alerts have been acknowledged yet.' : `No ${filter.toLowerCase()} acknowledged alerts.`
            }
          />
        </div>
      ) : (
        <div className="space-y-3">
          <AnimatePresence initial={false}>
            {filtered.map(alert => (
              <AlertCard
                key={alert.id}
                alert={alert}
                unitName={unitNameById(alert.unitId, alert.unitCode)}
                onAcknowledge={setAckTarget}
              />
            ))}
          </AnimatePresence>
        </div>
      )}

      <AnimatePresence>
        {ackTarget && (
          <AckModal
            alert={ackTarget}
            unitName={unitNameById(ackTarget.unitId, ackTarget.unitCode)}
            onClose={() => setAckTarget(null)}
            onSubmit={action => {
              if (ackTarget) ack({ id: ackTarget.id, action });
            }}
            loading={ackLoading}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
