import React, { useEffect } from 'react';
import {
  View, Text, ScrollView, StyleSheet, RefreshControl, TouchableOpacity,
} from 'react-native';
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { unitsApi, alertsApi } from '../services/api';
import { wsClient } from '../services/websocket';
import { useAuth } from '../auth/AuthContext';
import type { ColdUnit } from '../types';

dayjs.extend(relativeTime);

const BRAND = '#1A56DB';

const STATUS_CFG: Record<string, { label: string; color: string; bg: string; rank: number }> = {
  EXCURSION: { label: 'Excursion', color: '#E02424', bg: '#FEF2F2', rank: 0 },
  AT_RISK:   { label: 'At Risk',   color: '#D97706', bg: '#FFFBEB', rank: 1 },
  OFFLINE:   { label: 'Offline',   color: '#6B7280', bg: '#F9FAFB', rank: 2 },
  ok:        { label: 'Nominal',   color: '#057A55', bg: '#ECFDF5', rank: 3 },
};

const SEVERITY_COLOR: Record<string, string> = {
  LOW: '#057A55', MEDIUM: '#D97706', HIGH: '#E02424', CRITICAL: '#7C3AED',
};

function fromNow(ts: string | number) {
  return dayjs.unix(Number(ts)).fromNow();
}

// ── Donut chart ───────────────────────────────────────────────────────────────
const DS = 160;   // donut size
const DCX = DS / 2;
const DCY = DS / 2;
const DR  = 56;
const DSW = 22;
const DC  = 2 * Math.PI * DR;

function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const toRad = (d: number) => (d - 90) * Math.PI / 180;
  const x1 = cx + r * Math.cos(toRad(startDeg));
  const y1 = cy + r * Math.sin(toRad(startDeg));
  const x2 = cx + r * Math.cos(toRad(endDeg));
  const y2 = cy + r * Math.sin(toRad(endDeg));
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`;
}

function FleetDonut({ ok, atRisk, excursion, offline }: {
  ok: number; atRisk: number; excursion: number; offline: number;
}) {
  const total = ok + atRisk + excursion + offline || 1;
  const nominalPct = Math.round(ok / total * 100);

  const segs = [
    { value: ok,        color: '#10B981' },
    { value: excursion, color: '#EF4444' },
    { value: atRisk,    color: '#F59E0B' },
    { value: offline,   color: '#94A3B8' },
  ];

  const activeSegs = segs.filter(s => s.value > 0);

  let cursor = 0;
  const arcSegs = activeSegs.map(s => {
    const start = cursor;
    cursor += (s.value / total) * 360;
    return { color: s.color, start, end: cursor };
  });

  return (
    <Svg width={DS} height={DS}>
      <Circle cx={DCX} cy={DCY} r={DR} fill="none" stroke="#F3F4F6" strokeWidth={DSW} />
      {activeSegs.length === 1 ? (
        <Circle cx={DCX} cy={DCY} r={DR} fill="none" stroke={activeSegs[0].color} strokeWidth={DSW} />
      ) : arcSegs.map((s, idx) => (
        <Path
          key={idx}
          d={arcPath(DCX, DCY, DR, s.start, s.end)}
          stroke={s.color}
          strokeWidth={DSW}
          fill="none"
          strokeLinecap="butt"
        />
      ))}
      <SvgText x={DCX - 8} y={DCY - 4} textAnchor="middle" fontSize={24} fontWeight="800" fill="#111928">
        {nominalPct}
      </SvgText>
      <SvgText x={DCX + 18} y={DCY - 14} textAnchor="middle" fontSize={13} fontWeight="700" fill="#111928">
        %
      </SvgText>
      <SvgText x={DCX} y={DCY + 13} textAnchor="middle" fontSize={10} fill="#9CA3AF">
        IN RANGE
      </SvgText>
    </Svg>
  );
}

// ── KPI card ──────────────────────────────────────────────────────────────────
function KpiCard({ icon, label, value, color }: { icon: string; label: string; value: string | number; color: string }) {
  return (
    <View style={[styles.kpiCard, { borderTopColor: color }]}>
      <View style={[styles.kpiIcon, { backgroundColor: color + '18' }]}>
        <Ionicons name={icon as any} size={16} color={color} />
      </View>
      <Text style={[styles.kpiValue, { color }]}>{value}</Text>
      <Text style={styles.kpiLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

// ── Status badge ──────────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CFG[status] ?? { label: status, color: '#6B7280', bg: '#F9FAFB' };
  return (
    <View style={[styles.badge, { backgroundColor: cfg.bg }]}>
      <Text style={[styles.badgeText, { color: cfg.color }]}>{cfg.label}</Text>
    </View>
  );
}

// ── Risk ranking row ──────────────────────────────────────────────────────────
const RISK_SCORE: Record<string, number> = { EXCURSION: 95, AT_RISK: 65, OFFLINE: 40, ok: 12 };
const RISK_COLOR: Record<string, string> = { EXCURSION: '#EF4444', AT_RISK: '#F59E0B', OFFLINE: '#94A3B8', ok: '#10B981' };

function RiskRow({ unit, rank, onPress }: { unit: ColdUnit; rank: number; onPress: () => void }) {
  const score = RISK_SCORE[unit.status] ?? 10;
  const barColor = RISK_COLOR[unit.status] ?? '#94A3B8';
  return (
    <TouchableOpacity style={styles.riskRow} onPress={onPress} activeOpacity={0.7}>
      <Text style={styles.riskRank}>{rank}</Text>
      <View style={{ flex: 1 }}>
        <View style={styles.riskHeader}>
          <Text style={styles.riskName} numberOfLines={1}>{unit.name}</Text>
          <StatusBadge status={unit.status} />
        </View>
        <View style={styles.riskBarBg}>
          <View style={[styles.riskBar, { width: `${score}%`, backgroundColor: barColor }]} />
        </View>
      </View>
    </TouchableOpacity>
  );
}

// ── Alert row ─────────────────────────────────────────────────────────────────
function AlertRow({ alert }: { alert: any }) {
  const color = SEVERITY_COLOR[alert.severity] ?? '#6B7280';
  return (
    <View style={styles.alertRow}>
      <View style={[styles.alertDot, { backgroundColor: color }]} />
      <View style={{ flex: 1 }}>
        <View style={styles.alertHeader}>
          <Text style={styles.alertUnit}>{alert.unitCode ?? `Unit #${alert.unitId}`}</Text>
          <Text style={[styles.alertSev, { color }]}>{alert.severity}</Text>
        </View>
        <Text style={styles.alertMsg} numberOfLines={1}>{alert.message}</Text>
      </View>
      <Text style={styles.alertTime}>{fromNow(alert.ts)}</Text>
    </View>
  );
}

// ── Dashboard ─────────────────────────────────────────────────────────────────
export default function DashboardScreen() {
  const { accessToken } = useAuth();
  const navigation      = useNavigation<any>();
  const queryClient     = useQueryClient();

  const { data: units = [], isLoading: unitsLoading, refetch } = useQuery<ColdUnit[]>({
    queryKey: ['units'],
    queryFn:  unitsApi.list,
    refetchInterval: 30_000,
  });

  const { data: alerts = [] } = useQuery<any[]>({
    queryKey: ['alerts'],
    queryFn:  () => alertsApi.list('OPEN'),
    refetchInterval: 30_000,
  });

  useEffect(() => {
    if (!accessToken) return;
    wsClient.connect(accessToken);
    return () => wsClient.disconnect();
  }, [accessToken]);

  useEffect(() => {
    if (!units.length) return;
    units.forEach(unit => {
      wsClient.onUnitUpdate(unit.id, updated => {
        queryClient.setQueryData<ColdUnit[]>(['units'], prev =>
          prev?.map(u => (u.id === unit.id ? { ...u, status: updated.status } : u))
        );
      });
    });
  }, [units, queryClient]);

  const total      = units.length;
  const excursions = units.filter(u => u.status === 'EXCURSION').length;
  const atRisk     = units.filter(u => u.status === 'AT_RISK').length;
  const offline    = units.filter(u => u.status === 'OFFLINE').length;
  const okCount    = units.filter(u => u.status === 'ok').length;
  const nominalPct = total === 0 ? 0 : Math.round(okCount / total * 100);
  const openAlerts = Array.isArray(alerts) ? alerts.length : 0;

  const ranked = [...units]
    .sort((a, b) => (STATUS_CFG[a.status]?.rank ?? 9) - (STATUS_CFG[b.status]?.rank ?? 9))
    .slice(0, 6);

  const last5Alerts = [...(Array.isArray(alerts) ? alerts : [])]
    .sort((a, b) => Number(b.ts) - Number(a.ts))
    .slice(0, 5);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={unitsLoading} onRefresh={async () => { await refetch(); }} tintColor={BRAND} />}
      showsVerticalScrollIndicator={false}
    >
      {/* KPI strip */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.kpiRow}>
        <KpiCard icon="wifi-outline"          label="Total Units"  value={total}         color={BRAND}     />
        <KpiCard icon="pulse-outline"         label="Nominal"      value={`${nominalPct}%`} color="#057A55" />
        <KpiCard icon="notifications-outline" label="Open Alerts"  value={openAlerts}    color="#D97706"   />
        <KpiCard icon="trending-up-outline"   label="Excursions"   value={excursions}    color="#E02424"   />
        <KpiCard icon="shield-outline"        label="At Risk"      value={atRisk}        color="#7C3AED"   />
      </ScrollView>

      {/* Fleet status */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Fleet Status</Text>
          <Text style={styles.cardSub}>{total} units</Text>
        </View>
        <View style={styles.fleetBody}>
          <FleetDonut ok={okCount} atRisk={atRisk} excursion={excursions} offline={offline} />
          <View style={styles.fleetLegend}>
            {[
              { label: 'Nominal',   value: okCount,    color: '#10B981' },
              { label: 'At Risk',   value: atRisk,     color: '#F59E0B' },
              { label: 'Excursion', value: excursions, color: '#EF4444' },
              { label: 'Offline',   value: offline,    color: '#94A3B8' },
            ].map(s => (
              <View key={s.label} style={styles.legendRow}>
                <View style={[styles.dot, { backgroundColor: s.color }]} />
                <Text style={styles.legendLabel}>{s.label}</Text>
                <Text style={styles.legendValue}>{s.value}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      {/* AI Risk Ranking */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>AI Risk Ranking</Text>
          <Text style={styles.cardSub}>Top 6</Text>
        </View>
        {ranked.length === 0 ? (
          <Text style={styles.empty}>No units to rank</Text>
        ) : (
          ranked.map((u, i) => (
            <RiskRow
              key={u.id}
              unit={u}
              rank={i + 1}
              onPress={() => navigation.navigate('UnitDetail', { unitId: u.id })}
            />
          ))
        )}
      </View>

      {/* Live Alerts */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>
            <Ionicons name="notifications-outline" size={14} color={BRAND} />{'  '}Live Alerts
          </Text>
          <TouchableOpacity onPress={() => navigation.navigate('Alerts')}>
            <Text style={styles.viewAll}>View all →</Text>
          </TouchableOpacity>
        </View>
        {last5Alerts.length === 0 ? (
          <View style={styles.allClear}>
            <Ionicons name="checkmark-circle-outline" size={28} color="#10B981" />
            <Text style={styles.empty}>No recent alerts</Text>
          </View>
        ) : (
          last5Alerts.map(a => <AlertRow key={a.id} alert={a} />)
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root:      { flex: 1, backgroundColor: '#F3F4F6' },
  container: { padding: 16, paddingBottom: 32 },

  // KPI
  kpiRow: { gap: 10, paddingBottom: 16 },
  kpiCard: {
    width: 100, backgroundColor: '#fff', borderRadius: 14, padding: 12,
    borderTopWidth: 3, elevation: 2,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.07, shadowRadius: 4,
  },
  kpiIcon:  { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  kpiValue: { fontSize: 22, fontWeight: '800', marginBottom: 2 },
  kpiLabel: { fontSize: 10, color: '#6B7280', fontWeight: '500' },

  // Card
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 14,
    elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.07, shadowRadius: 4,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  cardTitle:  { fontSize: 14, fontWeight: '700', color: '#111928' },
  cardSub:    { fontSize: 12, color: '#9CA3AF' },

  // Fleet donut
  fleetBody:   { flexDirection: 'row', alignItems: 'center', gap: 16 },
  fleetLegend: { flex: 1, gap: 10 },
  legendRow:   { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot:         { width: 10, height: 10, borderRadius: 5 },
  legendLabel: { flex: 1, fontSize: 13, color: '#6B7280' },
  legendValue: { fontSize: 15, fontWeight: '700', color: '#111928' },

  // Risk ranking
  riskRow:    { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  riskRank:   { fontSize: 12, fontWeight: '700', color: '#9CA3AF', width: 18 },
  riskHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 },
  riskName:   { fontSize: 13, fontWeight: '600', color: '#111928', flex: 1, marginRight: 8 },
  riskBarBg:  { height: 6, backgroundColor: '#F3F4F6', borderRadius: 3, overflow: 'hidden' },
  riskBar:    { height: 6, borderRadius: 3 },

  // Alerts
  alertRow:   { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8,
                borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  alertDot:   { width: 8, height: 8, borderRadius: 4, marginTop: 4 },
  alertHeader:{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  alertUnit:  { fontSize: 13, fontWeight: '700', color: '#111928' },
  alertSev:   { fontSize: 10, fontWeight: '700' },
  alertMsg:   { fontSize: 12, color: '#6B7280' },
  alertTime:  { fontSize: 11, color: '#9CA3AF', marginTop: 2 },
  viewAll:    { fontSize: 12, color: BRAND, fontWeight: '600' },
  allClear:   { alignItems: 'center', paddingVertical: 12, gap: 6 },

  // Status badge
  badge:     { borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
  badgeText: { fontSize: 10, fontWeight: '700' },

  empty: { textAlign: 'center', color: '#9CA3AF', fontSize: 13, paddingVertical: 8 },
});
