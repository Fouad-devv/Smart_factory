import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Thermometer,
  Search,
  Wifi,
  WifiOff,
  AlertTriangle,
  CheckCircle,
  Target,
  Snowflake,
  Truck,
  Warehouse,
  Box,
  Plus,
} from 'lucide-react';
import { AddUnitDialog } from '../components/AddUnitDialog';
import { useKeycloak } from '../auth/KeycloakContext';
import { fetchUnits } from '../api/units';
import type { ColdUnit, UnitStatus } from '../types';
import { StatusPill } from '../components/ui/StatusPill';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { statusConfig, unitTypeLucideIcon, formatTargetTemp } from '../lib/unitHelpers';
import { cn } from '../lib/cn';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const UNIT_ICONS: Record<string, any> = { Snowflake, Thermometer, Truck, Warehouse, Box };

function UnitCard({ unit }: { unit: ColdUnit }) {
  const navigate = useNavigate();
  const cfg = statusConfig(unit.status);
  const UnitIcon = UNIT_ICONS[unitTypeLucideIcon(unit.unitType)] ?? Box;

  return (
    <motion.button
      onClick={() => navigate(`/units/${unit.id}`)}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.99 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      className={cn('w-full text-left surface border-t-2 rounded-2xl p-5 group', cfg.accent)}
    >
      <div className="flex justify-between items-start mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <UnitIcon className="w-5 h-5 shrink-0 text-slate-400 dark:text-slate-500" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white leading-tight truncate max-w-[140px]" title={unit.name}>
              {unit.name}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-500 mt-0.5 whitespace-nowrap">{unit.unitCode}</p>
          </div>
        </div>
        <StatusPill status={unit.status} />
      </div>

      <div className="flex items-end gap-1 mb-3">
        <Target className="w-4 h-4 text-slate-400 dark:text-slate-500 mb-1" />
        <span className="text-2xl font-bold text-slate-900 dark:text-white">
          {formatTargetTemp(unit.targetTemp)}
        </span>
      </div>

      <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-white/5">
        <span className="text-xs text-slate-500 dark:text-slate-500 truncate max-w-[140px]">
          {unit.site?.name ?? '—'}
        </span>
        <span className="text-xs text-blue-600 dark:text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity">
          View detail →
        </span>
      </div>
    </motion.button>
  );
}

const FILTER_TABS: Array<{ label: string; value: UnitStatus | 'ALL'; icon: typeof Wifi }> = [
  { label: 'All', value: 'ALL', icon: Wifi },
  { label: 'Nominal', value: 'ok', icon: CheckCircle },
  { label: 'At Risk', value: 'AT_RISK', icon: AlertTriangle },
  { label: 'Excursion', value: 'EXCURSION', icon: Thermometer },
  { label: 'Offline', value: 'OFFLINE', icon: WifiOff },
];

export default function UnitsPage() {
  const { user } = useKeycloak();
  const [adding, setAdding] = useState(false);
  const isAdmin = user?.roles.includes('ADMIN');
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
    const matchesSearch =
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.unitCode.toLowerCase().includes(q) ||
      (u.site?.name ?? '').toLowerCase().includes(q);
    return matchesFilter && matchesSearch;
  });

  const counts: Record<string, number> = { ALL: units.length };
  units.forEach(u => {
    counts[u.status] = (counts[u.status] ?? 0) + 1;
  });

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Cold Units</h2>
          <p className="text-sm text-slate-500 dark:text-slate-500 mt-0.5">
            {units.length} unit{units.length !== 1 ? 's' : ''} monitored
          </p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-40 sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search units…"
              className="input pl-9 py-2.5"
            />
          </div>
          {isAdmin && (
            <button className="btn-primary inline-flex items-center gap-2" onClick={() => setAdding(true)}>
              <Plus size={16} /> Add unit
            </button>
          )}
        </div>
      </div>

      {isAdmin && adding && (
        <AddUnitDialog onClose={() => setAdding(false)} onCreated={() => {
          setFilter('ALL');
          setSearch('');
          setAdding(false);
        }} />
      )}
      <div className="flex flex-wrap gap-2 mb-6">
        {FILTER_TABS.map(tab => {
          const count = counts[tab.value] ?? 0;
          const active = filter === tab.value;
          return (
            <button
              key={tab.value}
              onClick={() => setFilter(tab.value)}
              className={cn(
                'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-sm font-medium transition-colors',
                active
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20'
                  : 'surface text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/15'
              )}
            >
              <tab.icon className="w-3.5 h-3.5" />
              {tab.label}
              <span
                className={cn(
                  'text-xs px-1.5 py-0.5 rounded-full',
                  active ? 'bg-white/20' : 'bg-slate-100 dark:bg-slate-800'
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-[180px] w-full rounded-2xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Wifi}
          title="No units found"
          description={search ? 'Try a different search term.' : 'No units match this filter.'}
        />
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
          {filtered.map(unit => (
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
    </div>
  );
}
