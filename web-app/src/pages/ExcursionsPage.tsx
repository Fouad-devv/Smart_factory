import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import {
  TrendingUp,
  Clock,
  Thermometer,
  CheckCircle,
  AlertCircle,
  Activity,
  X,
} from 'lucide-react';
import { fetchExcursions, acknowledgeExcursion } from '../api/excursions';
import type { Excursion } from '../types';
import { formatAbsolute, formatDuration } from '../lib/dates';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { cn } from '../lib/cn';

// ── Status config ─────────────────────────────────────────────────────────────
// OPEN       = excursion is happening right now (temperature still out of range)
// CLOSED     = temperature returned to range but no one has reviewed it yet
// ACKNOWLEDGED = a user reviewed it and noted the corrective action taken
function statusConfig(status: string) {
  const s = (status ?? '').toUpperCase();
  const map: Record<string, { label: string; pill: string; icon: typeof AlertCircle; description: string }> = {
    OPEN: {
      label: 'Active',
      description: 'Temperature is currently out of range',
      pill: 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400 border-red-200 dark:border-red-500/20',
      icon: AlertCircle,
    },
    CLOSED: {
      label: 'Needs Review',
      description: 'Excursion ended — awaiting acknowledgement',
      pill: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/20',
      icon: Clock,
    },
    ACKNOWLEDGED: {
      label: 'Reviewed',
      description: 'Reviewed and corrective action recorded',
      pill: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20',
      icon: CheckCircle,
    },
  };
  return (
    map[s] ?? {
      label: status ?? '—',
      description: '',
      pill: 'bg-slate-100 dark:bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-500/20',
      icon: TrendingUp,
    }
  );
}

// ── Acknowledge modal ──────────────────────────────────────────────────────────
interface AckModalProps {
  ex: Excursion | null;
  onClose: () => void;
  onSubmit: (action: string) => void;
  loading: boolean;
}

function AckModal({ ex, onClose, onSubmit, loading }: AckModalProps) {
  const [action, setAction] = useState('');

  if (!ex) return null;

  const cfg = statusConfig(ex.status);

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
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Acknowledge Excursion</h3>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          <div className="surface-subtle rounded-xl p-3 mb-4 space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                {ex.unitCode ?? `Unit #${ex.unitId}`}
              </span>
              <span className={cn('text-xs font-semibold px-2 py-0.5 rounded-full border', cfg.pill)}>
                {cfg.label}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Started {formatAbsolute(ex.startedAt)}
              {ex.maxTemp != null && ` · Max ${ex.maxTemp.toFixed(1)} °C`}
            </p>
          </div>

          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
            Corrective action taken <span className="text-red-500">*</span>
          </label>
          <textarea
            value={action}
            onChange={e => setAction(e.target.value)}
            placeholder="Describe what was done to address this excursion…"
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

// ── Desktop row ───────────────────────────────────────────────────────────────
function ExcursionRow({ ex, onAcknowledge }: { ex: Excursion; onAcknowledge: (ex: Excursion) => void }) {
  const cfg = statusConfig(ex.status);
  const Icon = cfg.icon;
  const canAck = ex.status !== 'ACKNOWLEDGED';

  return (
    <div className="hidden md:grid grid-cols-6 gap-4 px-5 py-4 border-b border-slate-200 dark:border-white/5 hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors items-center">
      <div>
        <p className="text-sm font-medium text-slate-900 dark:text-white">
          {ex.unitCode ?? `Unit #${ex.unitId}`}
        </p>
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
        <p className="text-sm font-semibold text-red-600 dark:text-red-400">
          {ex.maxTemp != null ? `${ex.maxTemp.toFixed(1)} °C` : '—'}
        </p>
      </div>
      <div>
        <span className={cn('inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full border', cfg.pill)}>
          <Icon className="w-3 h-3" />
          {cfg.label}
        </span>
        {ex.actionTaken && (
          <p className="text-xs text-slate-500 dark:text-slate-500 mt-1 truncate max-w-[180px]" title={ex.actionTaken}>
            ✓ {ex.actionTaken}
          </p>
        )}
      </div>
      <div>
        {canAck ? (
          <button
            onClick={() => onAcknowledge(ex)}
            className="text-xs font-medium px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-600/20 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20 hover:bg-blue-100 dark:hover:bg-blue-600/30 transition-colors"
          >
            Acknowledge
          </button>
        ) : (
          <span className="text-xs text-slate-400 dark:text-slate-600">—</span>
        )}
      </div>
    </div>
  );
}

// ── Mobile card ───────────────────────────────────────────────────────────────
function ExcursionCard({ ex, onAcknowledge }: { ex: Excursion; onAcknowledge: (ex: Excursion) => void }) {
  const cfg = statusConfig(ex.status);
  const Icon = cfg.icon;
  const canAck = ex.status !== 'ACKNOWLEDGED';

  return (
    <div className="surface rounded-2xl p-4 md:hidden">
      <div className="flex items-start justify-between mb-3">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">
          {ex.unitCode ?? `Unit #${ex.unitId}`}
        </p>
        <span className={cn('inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full border', cfg.pill)}>
          <Icon className="w-3 h-3" />
          {cfg.label}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-3">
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
          <span className="font-semibold text-red-600 dark:text-red-400">
            Max {ex.maxTemp != null ? `${ex.maxTemp.toFixed(1)}°C` : '—'}
          </span>
        </div>
      </div>

      {ex.actionTaken && (
        <div className="mb-3 p-2 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 rounded-lg">
          <p className="text-xs text-emerald-700 dark:text-emerald-400">
            <CheckCircle className="w-3 h-3 inline mr-1" />
            {ex.actionTaken}
          </p>
        </div>
      )}

      {canAck && (
        <button
          onClick={() => onAcknowledge(ex)}
          className="w-full text-xs font-medium px-3 py-2 rounded-lg bg-blue-50 dark:bg-blue-600/20 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20 hover:bg-blue-100 dark:hover:bg-blue-600/30 transition-colors"
        >
          Acknowledge
        </button>
      )}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
const STATUS_TABS = [
  { label: 'All',          value: 'ALL' },
  { label: 'Active',       value: 'OPEN' },
  { label: 'Needs Review', value: 'CLOSED' },
  { label: 'Reviewed',     value: 'ACKNOWLEDGED' },
];

export default function ExcursionsPage() {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [ackTarget, setAckTarget]       = useState<Excursion | null>(null);
  const queryClient = useQueryClient();

  const { data: excursions, isLoading } = useQuery({
    queryKey: ['excursions'],
    queryFn: fetchExcursions,
    refetchInterval: 30_000,
  });

  const { mutate: ack, isPending: ackLoading } = useMutation({
    mutationFn: ({ id, action }: { id: string; action: string }) =>
      acknowledgeExcursion(id, action),
    onSuccess: () => {
      toast.success('Excursion acknowledged');
      setAckTarget(null);
      queryClient.invalidateQueries({ queryKey: ['excursions'] });
    },
    onError: () => toast.error('Failed to acknowledge excursion'),
  });

  const list = excursions ?? [];
  const activeCount = list.filter(e => e.status === 'OPEN').length;
  const needsReviewCount = list.filter(e => e.status === 'CLOSED').length;
  const reviewedCount = list.filter(e => e.status === 'ACKNOWLEDGED').length;

  const filtered = statusFilter === 'ALL' ? list : list.filter(e => e.status === statusFilter);

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-1">
          Temperature Excursions
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Temperature excursion history with corrective action tracking.
        </p>
      </div>

      {/* Summary cards */}
      {!isLoading && list.length > 0 && (
        <div className="grid grid-cols-3 gap-4 mb-6">
          {[
            { label: 'Active',       value: activeCount,      color: 'text-red-600 dark:text-red-400',     bg: 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/20',         icon: Activity },
            { label: 'Needs Review', value: needsReviewCount, color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20', icon: Clock },
            { label: 'Reviewed',     value: reviewedCount,    color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20', icon: CheckCircle },
          ].map(s => (
            <div key={s.label} className={cn('surface border rounded-2xl p-4 text-center', s.bg)}>
              <div className={cn('text-2xl font-bold mb-0.5', s.color)}>{s.value}</div>
              <div className="text-xs text-slate-500 dark:text-slate-500">{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Status filter tabs */}
      <div className="flex gap-1 mb-6 surface p-1 rounded-xl w-fit flex-wrap">
        {STATUS_TABS.map(t => {
          const count = t.value === 'ALL' ? list.length
            : t.value === 'OPEN' ? activeCount
            : t.value === 'CLOSED' ? needsReviewCount
            : reviewedCount;
          return (
            <button
              key={t.value}
              onClick={() => setStatusFilter(t.value)}
              className={cn(
                'text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors',
                statusFilter === t.value
                  ? 'bg-slate-700 dark:bg-slate-700 text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              )}
            >
              {t.label}
              {count > 0 && <span className="ml-1.5 opacity-80">({count})</span>}
            </button>
          );
        })}
      </div>

      {/* Desktop table */}
      <div className="hidden md:block surface rounded-2xl overflow-hidden">
        <div className="grid grid-cols-6 gap-4 px-5 py-3 border-b border-slate-200 dark:border-white/5">
          {['Unit', 'Started', 'Duration', 'Max Temp', 'Status', 'Action'].map(h => (
            <div key={h} className="text-xs font-semibold text-slate-500 dark:text-slate-500 uppercase tracking-wider">
              {h}
            </div>
          ))}
        </div>

        {isLoading ? (
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="hidden md:grid grid-cols-6 gap-4 px-5 py-4 border-b border-slate-200 dark:border-white/5">
              {Array.from({ length: 6 }).map((__, j) => <Skeleton key={j} className="h-4" />)}
            </div>
          ))
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={TrendingUp}
            title="No excursions"
            description={statusFilter === 'ALL' ? 'No temperature excursions recorded.' : `No ${STATUS_TABS.find(t => t.value === statusFilter)?.label.toLowerCase()} excursions.`}
          />
        ) : (
          filtered.map(ex => (
            <ExcursionRow key={ex.id} ex={ex} onAcknowledge={setAckTarget} />
          ))
        )}
      </div>

      {/* Mobile cards */}
      {isLoading ? (
        <div className="space-y-3 md:hidden">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-2xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="md:hidden surface rounded-2xl">
          <EmptyState
            icon={TrendingUp}
            title="No excursions"
            description={statusFilter === 'ALL' ? 'No temperature excursions recorded.' : `No ${STATUS_TABS.find(t => t.value === statusFilter)?.label.toLowerCase()} excursions.`}
          />
        </div>
      ) : (
        <div className="space-y-3 md:hidden">
          {filtered.map(ex => (
            <ExcursionCard key={ex.id} ex={ex} onAcknowledge={setAckTarget} />
          ))}
        </div>
      )}

      <AnimatePresence>
        {ackTarget && (
          <AckModal
            ex={ackTarget}
            onClose={() => setAckTarget(null)}
            onSubmit={action => ack({ id: ackTarget.id, action })}
            loading={ackLoading}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
