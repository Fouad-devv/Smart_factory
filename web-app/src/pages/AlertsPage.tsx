import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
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
import type { Alert, AlertSeverity } from '../types';

// ─── Severity config ──────────────────────────────────────────────────────────
function severityConfig(s: AlertSeverity) {
  const map: Record<AlertSeverity, { label: string; classes: string; icon: React.ElementType; border: string }> = {
    LOW:      { label: 'Low',      classes: 'bg-green-500/15 text-green-400 border-green-500/20',   icon: Shield,        border: 'border-l-green-500/50' },
    MEDIUM:   { label: 'Medium',   classes: 'bg-amber-500/15 text-amber-400 border-amber-500/20',   icon: AlertTriangle, border: 'border-l-amber-500/50' },
    HIGH:     { label: 'High',     classes: 'bg-red-500/15 text-red-400 border-red-500/20',         icon: Zap,           border: 'border-l-red-500/50' },
    CRITICAL: { label: 'Critical', classes: 'bg-purple-500/15 text-purple-400 border-purple-500/20', icon: Zap,          border: 'border-l-purple-500/50' },
  };
  return map[s] ?? map['MEDIUM'];
}

function relativeTime(isoTs: string): string {
  const diff = Date.now() - new Date(isoTs).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

// ─── Alert Card ───────────────────────────────────────────────────────────────
interface AlertCardProps {
  alert: Alert;
  onAcknowledge: (alert: Alert) => void;
  removing: boolean;
}

function AlertCard({ alert, onAcknowledge, removing }: AlertCardProps) {
  const cfg = severityConfig(alert.severity);
  const Icon = cfg.icon;

  return (
    <div
      className={`bg-slate-900 border border-white/5 border-l-2 ${cfg.border} rounded-2xl p-4 transition-all duration-500 ${
        removing ? 'opacity-0 scale-95 max-h-0 overflow-hidden' : 'opacity-100 scale-100'
      } hover:border-white/10`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div className={`mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${cfg.classes.split(' ').slice(0,1).join(' ')}`}>
            <Icon className={`w-4 h-4 ${cfg.classes.split(' ').slice(1).join(' ')}`} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="text-sm font-semibold text-white truncate">
                {alert.unitCode ?? `Unit #${alert.unitId}`}
              </span>
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${cfg.classes}`}>
                {cfg.label}
              </span>
              <span className="text-xs text-slate-500">{alert.alertType}</span>
            </div>
            <p className="text-sm text-slate-300 mb-2 leading-relaxed">{alert.message}</p>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Clock className="w-3 h-3" />
              {relativeTime(alert.ts)}
            </div>
            {alert.acknowledged && alert.actionTaken && (
              <div className="mt-2 p-2 bg-green-500/10 border border-green-500/20 rounded-lg">
                <p className="text-xs text-green-400">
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
            className="shrink-0 text-xs font-medium px-3 py-1.5 rounded-lg bg-blue-600/20 text-blue-400 border border-blue-500/20 hover:bg-blue-600/30 transition-colors"
          >
            Acknowledge
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Acknowledge Modal ────────────────────────────────────────────────────────
interface AckModalProps {
  alert: Alert | null;
  onClose: () => void;
  onSubmit: (action: string) => void;
  loading: boolean;
}

function AckModal({ alert, onClose, onSubmit, loading }: AckModalProps) {
  const [action, setAction] = useState('');

  if (!alert) return null;

  const cfg = severityConfig(alert.severity);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative w-full max-w-md bg-slate-900 border border-white/10 rounded-2xl shadow-2xl animate-slide-up">
        <div className="flex items-center justify-between p-5 border-b border-white/5">
          <h3 className="text-base font-bold text-white">Acknowledge Alert</h3>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          <div className="bg-slate-800/60 border border-white/5 rounded-xl p-3 mb-4">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-sm font-semibold text-white">{alert.unitCode ?? `Unit #${alert.unitId}`}</span>
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${cfg.classes}`}>
                {cfg.label}
              </span>
            </div>
            <p className="text-sm text-slate-400">{alert.message}</p>
          </div>

          <label className="block text-sm font-medium text-slate-300 mb-2">
            Corrective action taken <span className="text-red-400">*</span>
          </label>
          <textarea
            value={action}
            onChange={e => setAction(e.target.value)}
            placeholder="Describe the corrective action taken..."
            rows={4}
            className="w-full bg-slate-800 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-600 resize-none focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-colors"
          />
        </div>

        <div className="flex gap-3 p-5 pt-0">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium text-slate-400 bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => onSubmit(action)}
            disabled={!action.trim() || loading}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <CheckCircle className="w-4 h-4" />
            )}
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────
function AlertSkeleton() {
  return (
    <div className="bg-slate-900 border border-white/5 rounded-2xl p-4 animate-pulse">
      <div className="flex gap-3">
        <div className="w-8 h-8 bg-slate-800 rounded-lg shrink-0" />
        <div className="flex-1">
          <div className="h-4 w-32 bg-slate-800 rounded mb-2" />
          <div className="h-3 w-full bg-slate-800 rounded mb-1" />
          <div className="h-3 w-3/4 bg-slate-800 rounded" />
        </div>
      </div>
    </div>
  );
}

// ─── Alerts Page ──────────────────────────────────────────────────────────────
const FILTERS: Array<{ label: string; value: string }> = [
  { label: 'All', value: 'ALL' },
  { label: 'Low', value: 'LOW' },
  { label: 'Medium', value: 'MEDIUM' },
  { label: 'High', value: 'HIGH' },
  { label: 'Critical', value: 'CRITICAL' },
];

export default function AlertsPage() {
  const [filter, setFilter] = useState<string>('ALL');
  const [ackTarget, setAckTarget] = useState<Alert | null>(null);
  const [removingIds, setRemovingIds] = useState<Set<number>>(new Set());

  const queryClient = useQueryClient();

  const { data: alerts, isLoading } = useQuery({
    queryKey: ['alerts'],
    queryFn: () => fetchAlerts(),
    refetchInterval: 15_000,
  });

  const { mutate: ack, isPending: ackLoading } = useMutation({
    mutationFn: ({ id, action }: { id: number; action: string }) =>
      acknowledgeAlert(id, action),
    onSuccess: (_, variables) => {
      // Start removal animation
      setRemovingIds(prev => new Set(prev).add(variables.id));
      setAckTarget(null);
      setTimeout(() => {
        setRemovingIds(prev => {
          const next = new Set(prev);
          next.delete(variables.id);
          return next;
        });
        queryClient.invalidateQueries({ queryKey: ['alerts'] });
      }, 500);
    },
  });

  const filtered = alerts?.filter(a => {
    if (filter === 'ALL') return true;
    return a.severity === filter;
  }) ?? [];

  const openCount = alerts?.filter(a => !a.acknowledged).length ?? 0;

  return (
    <div className="p-4 sm:p-6 lg:p-8 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-white">Alerts</h2>
          {openCount > 0 && (
            <p className="text-sm text-slate-400 mt-0.5">
              {openCount} open {openCount === 1 ? 'alert' : 'alerts'} require attention
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Filter className="w-4 h-4" />
          {alerts?.length ?? 0} total
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 flex-wrap mb-6 bg-slate-900 border border-white/5 p-1 rounded-xl w-fit">
        {FILTERS.map(f => {
          const count = f.value === 'ALL'
            ? (alerts?.length ?? 0)
            : (alerts?.filter(a => a.severity === f.value).length ?? 0);

          const activeBg: Record<string, string> = {
            ALL:      'bg-slate-700 text-white',
            LOW:      'bg-green-600/80 text-white',
            MEDIUM:   'bg-amber-600/80 text-white',
            HIGH:     'bg-red-600/80 text-white',
            CRITICAL: 'bg-purple-600/80 text-white',
          };

          return (
            <button
              key={f.value}
              onClick={() => setFilter(f.value)}
              className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-all ${
                filter === f.value
                  ? activeBg[f.value]
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {f.label}
              {count > 0 && (
                <span className={`ml-1.5 opacity-70`}>({count})</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Alert list */}
      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => <AlertSkeleton key={i} />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-slate-900 border border-white/5 rounded-2xl p-16 text-center">
          <div className="w-16 h-16 rounded-2xl bg-slate-800 flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="w-8 h-8 text-green-500/50" />
          </div>
          <h3 className="text-white font-semibold mb-2">All clear</h3>
          <p className="text-slate-500 text-sm">
            {filter === 'ALL' ? 'No alerts at this time.' : `No ${filter.toLowerCase()} alerts.`}
          </p>
        </div>
      ) : (
        <div className="space-y-3 animate-slide-up">
          {filtered.map(alert => (
            <AlertCard
              key={alert.id}
              alert={alert}
              onAcknowledge={setAckTarget}
              removing={removingIds.has(alert.id)}
            />
          ))}
        </div>
      )}

      {/* Acknowledge modal */}
      <AckModal
        alert={ackTarget}
        onClose={() => setAckTarget(null)}
        onSubmit={action => {
          if (ackTarget) ack({ id: ackTarget.id, action });
        }}
        loading={ackLoading}
      />
    </div>
  );
}
