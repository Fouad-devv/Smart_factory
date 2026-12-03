import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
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

// ─── Quality status config ────────────────────────────────────────────────────
function qualityStatusConfig(status: Lot['qualityStatus']) {
  const map: Record<Lot['qualityStatus'], { label: string; classes: string; icon: React.ElementType }> = {
    ok:        { label: 'OK',         classes: 'bg-green-500/15 text-green-400 border-green-500/20',   icon: CheckCircle },
    in_review: { label: 'In Review',  classes: 'bg-amber-500/15 text-amber-400 border-amber-500/20',  icon: AlertTriangle },
    released:  { label: 'Released',   classes: 'bg-blue-500/15 text-blue-400 border-blue-500/20',     icon: CheckCircle },
    rejected:  { label: 'Rejected',   classes: 'bg-red-500/15 text-red-400 border-red-500/20',        icon: XCircle },
  };
  return map[status] ?? map['ok'];
}

// ─── Quality Page ─────────────────────────────────────────────────────────────
export default function QualityPage() {
  const [barcode, setBarcode] = useState('');
  const [lot, setLot] = useState<Lot | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [decision, setDecision] = useState<'released' | 'rejected' | null>(null);
  const [comment, setComment] = useState('');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [fetchLoading, setFetchLoading] = useState(false);

  const { mutate: submitDecision, isPending: submitting, isError: submitError, reset: resetMutation } = useMutation({
    mutationFn: () => {
      if (!lot || !decision) throw new Error('Missing lot or decision');
      return postQualityDecision(lot.id, decision, comment);
    },
    onSuccess: () => {
      setSuccessMsg(`Lot "${lot?.name}" has been ${decision} successfully.`);
      setDecision(null);
      setComment('');
    },
  });

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!barcode.trim()) return;
    setFetchLoading(true);
    setFetchError(null);
    setLot(null);
    setSuccessMsg(null);
    resetMutation();
    try {
      const result = await fetchLotByBarcode(barcode.trim());
      setLot(result);
    } catch {
      setFetchError('Lot not found. Please check the barcode and try again.');
    } finally {
      setFetchLoading(false);
    }
  }

  const cfg = lot ? qualityStatusConfig(lot.qualityStatus) : null;
  const StatusIcon = cfg?.icon;

  const isExpiringSoon = lot?.expirationDate
    ? (new Date(lot.expirationDate).getTime() - Date.now()) < 7 * 24 * 60 * 60 * 1000
    : false;

  return (
    <div className="p-4 sm:p-6 lg:p-8 animate-fade-in max-w-2xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-xl font-bold text-white mb-1">Quality Control</h2>
        <p className="text-sm text-slate-400">Scan a lot barcode to retrieve details and submit a quality decision.</p>
      </div>

      {/* Barcode search */}
      <form onSubmit={handleSearch} className="mb-6">
        <label className="block text-sm font-medium text-slate-300 mb-2">
          Lot Barcode
        </label>
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              value={barcode}
              onChange={e => setBarcode(e.target.value)}
              placeholder="Enter or scan barcode..."
              className="w-full bg-slate-900 border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={!barcode.trim() || fetchLoading}
            className="px-5 py-3 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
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
          <p className="mt-2 text-sm text-red-400 flex items-center gap-1.5">
            <XCircle className="w-4 h-4" />
            {fetchError}
          </p>
        )}
      </form>

      {/* Success message */}
      {successMsg && (
        <div className="bg-green-500/10 border border-green-500/20 rounded-2xl p-4 mb-6 flex items-start gap-3 animate-slide-up">
          <CheckCircle className="w-5 h-5 text-green-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-green-400 mb-0.5">Decision submitted</p>
            <p className="text-sm text-green-300/80">{successMsg}</p>
          </div>
        </div>
      )}

      {/* Lot card */}
      {lot && cfg && StatusIcon && (
        <div className="bg-slate-900 border border-white/5 rounded-2xl overflow-hidden mb-6 animate-slide-up">
          {/* Card header */}
          <div className="bg-slate-800/60 px-5 py-4 border-b border-white/5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center">
                  <Package className="w-5 h-5 text-blue-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">{lot.name}</h3>
                  <p className="text-sm text-slate-400">{lot.productName}</p>
                </div>
              </div>
              <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${cfg.classes}`}>
                <StatusIcon className="w-3 h-3" />
                {cfg.label}
              </span>
            </div>
          </div>

          {/* Details */}
          <div className="p-5 grid grid-cols-2 gap-4">
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-slate-500 mb-0.5">Location</p>
                <p className="text-sm text-white">{lot.locationCode}</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Calendar className={`w-4 h-4 mt-0.5 shrink-0 ${isExpiringSoon ? 'text-amber-400' : 'text-slate-500'}`} />
              <div>
                <p className="text-xs text-slate-500 mb-0.5">Expiration</p>
                <p className={`text-sm ${isExpiringSoon ? 'text-amber-400 font-semibold' : 'text-white'}`}>
                  {new Date(lot.expirationDate).toLocaleDateString()}
                  {isExpiringSoon && <span className="ml-1 text-xs">(Soon!)</span>}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <TrendingUp className={`w-4 h-4 mt-0.5 shrink-0 ${lot.excursionCount > 0 ? 'text-red-400' : 'text-slate-500'}`} />
              <div>
                <p className="text-xs text-slate-500 mb-0.5">Excursions</p>
                <p className={`text-sm font-semibold ${lot.excursionCount > 0 ? 'text-red-400' : 'text-green-400'}`}>
                  {lot.excursionCount} excursion{lot.excursionCount !== 1 ? 's' : ''}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Decision form */}
      {lot && !successMsg && (
        <div className="bg-slate-900 border border-white/5 rounded-2xl p-5 animate-slide-up">
          <h4 className="text-sm font-semibold text-white mb-4">Quality Decision</h4>

          {/* Decision buttons */}
          <div className="grid grid-cols-2 gap-3 mb-4">
            <button
              onClick={() => { setDecision('released'); resetMutation(); }}
              className={`flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-all border ${
                decision === 'released'
                  ? 'bg-green-600/80 text-white border-green-500/50 shadow-lg shadow-green-500/20'
                  : 'bg-green-500/10 text-green-400 border-green-500/20 hover:bg-green-500/20'
              }`}
            >
              <CheckCircle className="w-4 h-4" />
              Release
            </button>
            <button
              onClick={() => { setDecision('rejected'); resetMutation(); }}
              className={`flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-all border ${
                decision === 'rejected'
                  ? 'bg-red-600/80 text-white border-red-500/50 shadow-lg shadow-red-500/20'
                  : 'bg-red-500/10 text-red-400 border-red-500/20 hover:bg-red-500/20'
              }`}
            >
              <XCircle className="w-4 h-4" />
              Reject
            </button>
          </div>

          {/* Comment */}
          {decision && (
            <div className="mb-4 animate-slide-up">
              <label className="block text-sm text-slate-300 mb-2">
                Comment <span className="text-slate-500">(optional)</span>
              </label>
              <textarea
                value={comment}
                onChange={e => setComment(e.target.value)}
                placeholder="Add a comment about your decision..."
                rows={3}
                className="w-full bg-slate-800 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-600 resize-none focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-colors"
              />
            </div>
          )}

          {submitError && (
            <p className="text-sm text-red-400 mb-3 flex items-center gap-1.5">
              <XCircle className="w-4 h-4" />
              Failed to submit decision. Please try again.
            </p>
          )}

          <button
            onClick={() => submitDecision()}
            disabled={!decision || submitting}
            className="w-full py-3 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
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
            {decision ? `Confirm ${decision === 'released' ? 'Release' : 'Rejection'}` : 'Select a decision'}
          </button>
        </div>
      )}

      {/* Empty state */}
      {!lot && !fetchLoading && !fetchError && (
        <div className="bg-slate-900 border border-white/5 rounded-2xl p-16 text-center">
          <div className="w-16 h-16 rounded-2xl bg-slate-800 flex items-center justify-center mx-auto mb-4">
            <Package className="w-8 h-8 text-slate-600" />
          </div>
          <h3 className="text-white font-semibold mb-2">No lot selected</h3>
          <p className="text-slate-500 text-sm">Enter a barcode above to look up a lot.</p>
        </div>
      )}
    </div>
  );
}
