import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Thermometer, Search, Wifi, WifiOff, AlertTriangle, CheckCircle } from 'lucide-react';
import { fetchUnits } from '../api/units';
import type { ColdUnit, UnitStatus } from '../types';

function statusConfig(status: UnitStatus) {
  const map: Record<UnitStatus, { label: string; classes: string; dot: string; accentBorder: string }> = {
    ok:        { label: 'OK',        classes: 'bg-green-500/15 text-green-400 border-green-500/20',   dot: 'bg-green-400',  accentBorder: 'border-t-green-500/50'  },
    AT_RISK:   { label: 'At Risk',   classes: 'bg-amber-500/15 text-amber-400 border-amber-500/20',   dot: 'bg-amber-400',  accentBorder: 'border-t-amber-500/50'  },
    EXCURSION: { label: 'Excursion', classes: 'bg-red-500/15 text-red-400 border-red-500/20',         dot: 'bg-red-400',    accentBorder: 'border-t-red-500/50'    },
    OFFLINE:   { label: 'Offline',   classes: 'bg-slate-600/40 text-slate-400 border-slate-600/40',   dot: 'bg-slate-500',  accentBorder: 'border-t-slate-600/40'  },
  };
  return map[status] ?? map['ok'];
}

function unitTypeIcon(type: string) {
  const lower = type.toLowerCase();
  if (lower.includes('freezer')) return '❄️';
  if (lower.includes('refrigerator') || lower.includes('fridge')) return '🌡️';
  if (lower.includes('truck')) return '🚛';
  if (lower.includes('room')) return '🏭';
  return '📦';
}

function SkeletonCard() {
  return (
    <div className="bg-slate-900 border border-white/5 rounded-2xl p-5 animate-pulse">
      <div className="flex justify-between items-start mb-4">
        <div className="h-4 w-28 bg-slate-800 rounded" />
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

function UnitCard({ unit }: { unit: ColdUnit }) {
  const navigate = useNavigate();
  const cfg = statusConfig(unit.status);

  return (
    <button
      onClick={() => navigate(`/units/${unit.id}`)}
      className={`w-full text-left bg-slate-900 border border-white/5 border-t-2 ${cfg.accentBorder} rounded-2xl p-5 hover:scale-[1.02] hover:border-white/10 transition-all duration-200 group`}
    >
      <div className="flex justify-between items-start mb-3">
        <div className="flex items-center gap-2.5">
          <span className="text-xl leading-none">{unitTypeIcon(unit.unitType)}</span>
          <div>
            <p className="text-sm font-semibold text-white leading-tight">{unit.name}</p>
            <p className="text-xs text-slate-500 mt-0.5">{unit.unitCode}</p>
          </div>
        </div>
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full border ${cfg.classes}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot} animate-pulse`} />
          {cfg.label}
        </span>
      </div>

      <div className="flex items-end gap-1 mb-3">
        {unit.targetTemp != null ? (
          <>
            <span className="text-2xl font-bold text-white">{unit.targetTemp}°</span>
            <span className="text-sm text-slate-500 mb-0.5">C target</span>
          </>
        ) : (
          <span className="text-sm text-slate-500">No target set</span>
        )}
      </div>

      <div className="flex items-center justify-between pt-3 border-t border-white/5">
        <span className="text-xs text-slate-500 truncate max-w-[140px]">{unit.site?.name ?? '—'}</span>
        <span className="text-xs text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity">View detail →</span>
      </div>
    </button>
  );
}

const FILTER_TABS: { label: string; value: UnitStatus | 'ALL'; icon: typeof Wifi }[] = [
  { label: 'All',       value: 'ALL',       icon: Wifi        },
  { label: 'OK',        value: 'ok',        icon: CheckCircle },
  { label: 'At Risk',   value: 'AT_RISK',   icon: AlertTriangle },
  { label: 'Excursion', value: 'EXCURSION', icon: Thermometer },
  { label: 'Offline',   value: 'OFFLINE',   icon: WifiOff     },
];

export default function UnitsPage() {
  const [filter, setFilter] = useState<UnitStatus | 'ALL'>('ALL');
  const [search, setSearch] = useState('');

  const { data: units = [], isLoading } = useQuery({
    queryKey: ['units'],
    queryFn: fetchUnits,
    refetchInterval: 15_000,
  });

  const filtered = units.filter(u => {
    const matchesFilter = filter === 'ALL' || u.status === filter;
    const q = search.toLowerCase();
    const matchesSearch = !q ||
      u.name.toLowerCase().includes(q) ||
      u.unitCode.toLowerCase().includes(q) ||
      (u.site?.name ?? '').toLowerCase().includes(q);
    return matchesFilter && matchesSearch;
  });

  const counts: Record<string, number> = { ALL: units.length };
  units.forEach(u => { counts[u.status] = (counts[u.status] ?? 0) + 1; });

  return (
    <div className="animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Cold Units</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {units.length} unit{units.length !== 1 ? 's' : ''} monitored
          </p>
        </div>
        {/* Search */}
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search units…"
            className="w-full bg-slate-900 border border-white/10 rounded-xl pl-9 pr-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500/50 transition-colors"
          />
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        {FILTER_TABS.map(tab => {
          const count = counts[tab.value] ?? 0;
          const active = filter === tab.value;
          return (
            <button
              key={tab.value}
              onClick={() => setFilter(tab.value)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                active
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20'
                  : 'bg-slate-900 border border-white/5 text-slate-400 hover:text-white hover:border-white/15'
              }`}
            >
              <tab.icon className="w-3.5 h-3.5" />
              {tab.label}
              <span className={`text-xs px-1.5 py-0.5 rounded-full ${active ? 'bg-white/20' : 'bg-slate-800'}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-white/5 flex items-center justify-center mb-4">
            <Wifi className="w-7 h-7 text-slate-600" />
          </div>
          <p className="text-slate-400 font-medium mb-1">No units found</p>
          <p className="text-sm text-slate-600">
            {search ? 'Try a different search term' : 'No units match this filter'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map(unit => <UnitCard key={unit.id} unit={unit} />)}
        </div>
      )}
    </div>
  );
}
