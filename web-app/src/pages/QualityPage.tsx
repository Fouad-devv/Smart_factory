import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import axios from 'axios';
import {
  Search,
  Package,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Calendar,
  MapPin,
  TrendingUp,
  Loader2,
} from 'lucide-react';
import { fetchLotByBarcode, postQualityDecision } from '../api/lots';
import type { Lot } from '../types';
import { formatDate } from '../lib/dates';
import { EmptyState } from '../components/ui/EmptyState';
import { cn } from '../lib/cn';

function qualityStatusConfig(status: Lot['qualityStatus']) {
  const map: Record<Lot['qualityStatus'], { label: string; pill: string; icon: React.ElementType }> = {
    ok: {
      label: 'OK',
      pill: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20',
      icon: CheckCircle,
    },
    in_review: {
      label: 'In Review',
      pill: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/20',
      icon: AlertTriangle,
    },
    released: {
      label: 'Released',
      pill: 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-500/20',
      icon: CheckCircle,
    },
    rejected: {
      label: 'Rejected',
      pill: 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400 border-red-200 dark:border-red-500/20',
      icon: XCircle,
    },
  };
  return map[status] ?? map['ok'];
}

export default function QualityPage() {
  const [barcode, setBarcode] = useState('');
  const [lot, setLot] = useState<Lot | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [decision, setDecision] = useState<'released' | 'rejected' | null>(null);
  const [comment, setComment] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [fetchLoading, setFetchLoading] = useState(false);

  const {
    mutate: submitDecision,
    isPending: submitting,
    reset: resetMutation,
  } = useMutation({
    mutationFn: () => {
      if (!lot || !decision) throw new Error('Missing lot or decision');
      return postQualityDecision(lot.id, decision, comment);
    },
    onSuccess: () => {
      toast.success('Quality decision submitted', {
        description: `Lot "${lot?.name}" has been ${decision}.`,
      });
      setSubmitted(true);
      setDecision(null);
      setComment('');
    },
    onError: () => {
      toast.error('Failed to submit decision', {
        description: 'Please try again.',
      });
    },
  });

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!barcode.trim()) return;
    setFetchLoading(true);
    setFetchError(null);
    setLot(null);
    setSubmitted(false);
    resetMutation();
    try {
      const result = await fetchLotByBarcode(barcode.trim());
      setLot(result);
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        setFetchError('Lot not found. Please check the barcode and try again.');
      } else {
        setFetchError('Failed to look up lot. Please try again.');
      }
    } finally {
      setFetchLoading(false);
    }
  }

  const cfg = lot ? qualityStatusConfig(lot.qualityStatus) : null;
  const StatusIcon = cfg?.icon;

  const isExpiringSoon = lot?.expirationDate
    ? new Date(lot.expirationDate).getTime() - Date.now() < 7 * 24 * 60 * 60 * 1000
    : false;

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-1">
          Quality Control
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Scan a lot barcode to retrieve details and submit a quality decision.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left column: search + lot info */}
        <div className="space-y-6">
          <form onSubmit={handleSearch}>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
              Lot Barcode
            </label>
            <div className="flex gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-slate-500" />
                <input
                  type="text"
                  value={barcode}
                  onChange={e => setBarcode(e.target.value)}
                  placeholder="Enter or scan barcode..."
                  className="input pl-10"
                />
              </div>
              <button
                type="submit"
                disabled={!barcode.trim() || fetchLoading}
                className="btn-primary px-5 py-3 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {fetchLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                Search
              </button>
            </div>

            {fetchError && (
              <p className="mt-2 text-sm text-red-600 dark:text-red-400 flex items-center gap-1.5">
                <XCircle className="w-4 h-4" />
                {fetchError}
              </p>
            )}
          </form>

          {fetchLoading && !lot && (
            <div className="surface rounded-2xl p-10 text-center text-sm text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-slate-400" />
              Looking up lot…
            </div>
          )}

          {lot && cfg && StatusIcon && (
            <div className="surface rounded-2xl overflow-hidden">
              <div className="bg-slate-50 dark:bg-slate-800/60 px-5 py-4 border-b border-slate-200 dark:border-white/5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 flex items-center justify-center">
                      <Package className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {lot.name}
                      </h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400">{lot.productName}</p>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border',
                      cfg.pill
                    )}
                  >
                    <StatusIcon className="w-3 h-3" />
                    {cfg.label}
                  </span>
                </div>
              </div>

              <div className="p-5 grid grid-cols-2 gap-4">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-slate-400 dark:text-slate-500 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-500 mb-0.5">Location</p>
                    <p className="text-sm text-slate-900 dark:text-white">{lot.locationCode}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Calendar
                    className={cn(
                      'w-4 h-4 mt-0.5 shrink-0',
                      isExpiringSoon ? 'text-amber-500' : 'text-slate-400 dark:text-slate-500'
                    )}
                  />
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-500 mb-0.5">Expiration</p>
                    <p
                      className={cn(
                        'text-sm',
                        isExpiringSoon
                          ? 'text-amber-600 dark:text-amber-400 font-semibold'
                          : 'text-slate-900 dark:text-white'
                      )}
                    >
                      {formatDate(lot.expirationDate)}
                      {isExpiringSoon && <span className="ml-1 text-xs">(Soon!)</span>}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <TrendingUp
                    className={cn(
                      'w-4 h-4 mt-0.5 shrink-0',
                      lot.excursionCount > 0 ? 'text-red-500' : 'text-slate-400 dark:text-slate-500'
                    )}
                  />
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-500 mb-0.5">Excursions</p>
                    <p
                      className={cn(
                        'text-sm font-semibold',
                        lot.excursionCount > 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      )}
                    >
                      {lot.excursionCount} excursion{lot.excursionCount !== 1 ? 's' : ''}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {!lot && !fetchLoading && !fetchError && (
            <div className="surface rounded-2xl">
              <EmptyState
                icon={Package}
                title="No lot selected"
                description="Enter a barcode above to look up a lot."
              />
            </div>
          )}
        </div>

        {/* Right column: decision */}
        <div>
          {lot && !submitted && (
            <div className="surface rounded-2xl p-5">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
                Quality Decision
              </h4>

              <div className="grid grid-cols-2 gap-3 mb-4">
                <button
                  onClick={() => {
                    setDecision('released');
                    resetMutation();
                  }}
                  className={cn(
                    'flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-all border',
                    decision === 'released'
                      ? 'bg-emerald-600 text-white border-emerald-500/50 shadow-lg shadow-emerald-500/20'
                      : 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20 hover:bg-emerald-100 dark:hover:bg-emerald-500/20'
                  )}
                >
                  <CheckCircle className="w-4 h-4" />
                  Release
                </button>
                <button
                  onClick={() => {
                    setDecision('rejected');
                    resetMutation();
                  }}
                  className={cn(
                    'flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-all border',
                    decision === 'rejected'
                      ? 'bg-red-600 text-white border-red-500/50 shadow-lg shadow-red-500/20'
                      : 'bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400 border-red-200 dark:border-red-500/20 hover:bg-red-100 dark:hover:bg-red-500/20'
                  )}
                >
                  <XCircle className="w-4 h-4" />
                  Reject
                </button>
              </div>

              {decision && (
                <div className="mb-4">
                  <label className="block text-sm text-slate-700 dark:text-slate-300 mb-2">
                    Comment <span className="text-slate-500">(optional)</span>
                  </label>
                  <textarea
                    value={comment}
                    onChange={e => setComment(e.target.value)}
                    placeholder="Add a comment about your decision..."
                    rows={3}
                    className="input resize-none"
                  />
                </div>
              )}

              <button
                onClick={() => submitDecision()}
                disabled={!decision || submitting}
                className="w-full btn-primary py-3 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : decision === 'released' ? (
                  <CheckCircle className="w-4 h-4" />
                ) : decision === 'rejected' ? (
                  <XCircle className="w-4 h-4" />
                ) : (
                  <Package className="w-4 h-4" />
                )}
                {decision
                  ? `Confirm ${decision === 'released' ? 'Release' : 'Rejection'}`
                  : 'Select a decision'}
              </button>
            </div>
          )}

          {submitted && (
            <div className="surface rounded-2xl p-5 border-emerald-200 dark:border-emerald-500/20 bg-emerald-50 dark:bg-emerald-500/10">
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                    Decision submitted
                  </p>
                  <p className="text-sm text-emerald-700/80 dark:text-emerald-300/80 mt-1">
                    Scan another barcode to continue.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
