import React from 'react';
import {
  View, Text, ScrollView, StyleSheet, ActivityIndicator,
} from 'react-native';
import { Svg, Polyline, Line, Text as SvgText } from 'react-native-svg';
import { useQuery } from '@tanstack/react-query';
import { useRoute } from '@react-navigation/native';
import dayjs from 'dayjs';
import UnitAdminActions from '../components/UnitAdminActions';
import { useAuth } from '../auth/AuthContext';
import { unitsApi } from '../services/api';
import type { Prediction, UnitSample } from '../types';

// ── Inline SVG temperature chart ───────────────────────────────

interface ChartProps {
  data: { x: Date; y: number }[];
  tMin: number;
  tMax: number;
}

function TempChart({ data, tMin, tMax }: ChartProps) {
  const W = 320, H = 160;
  const PAD = { top: 10, right: 12, bottom: 32, left: 36 };
  const iW = W - PAD.left - PAD.right;
  const iH = H - PAD.top - PAD.bottom;

  if (data.length < 2) {
    return <Text style={styles.noData}>Not enough data for chart.</Text>;
  }

  const xMin = data[0].x.getTime();
  const xMax = data[data.length - 1].x.getTime();
  const yValues = data.map(d => d.y).concat([tMin - 0.5, tMax + 0.5]);
  const yMin = Math.min(...yValues);
  const yMax = Math.max(...yValues);
  const yRange = yMax - yMin || 1;
  const xRange = xMax - xMin || 1;

  const toX = (t: number) => PAD.left + ((t - xMin) / xRange) * iW;
  const toY = (v: number) => PAD.top + iH - ((v - yMin) / yRange) * iH;

  const points = data.map(d => `${toX(d.x.getTime())},${toY(d.y)}`).join(' ');
  const tMaxY = toY(tMax).toFixed(1);
  const tMinY = toY(tMin).toFixed(1);
  const x0 = toX(xMin).toFixed(1);
  const x1 = toX(xMax).toFixed(1);

  // X axis ticks — ~4 labels
  const tickCount = 4;
  const xTicks = Array.from({ length: tickCount + 1 }, (_, i) =>
    xMin + (i / tickCount) * (xMax - xMin)
  );

  // Y axis ticks — ~4 labels
  const yStep = Math.ceil(yRange / 4 * 2) / 2;
  const yTickStart = Math.floor(yMin / yStep) * yStep;
  const yTicks: number[] = [];
  for (let v = yTickStart; v <= yMax + 0.01; v += yStep) yTicks.push(v);

  return (
    <Svg width={W} height={H}>
      {/* tMax threshold line (red dashed) */}
      <Line
        x1={x0} y1={tMaxY} x2={x1} y2={tMaxY}
        stroke="#E02424" strokeWidth={1} strokeDasharray="4,4"
      />
      {/* tMin threshold line (blue dashed) */}
      <Line
        x1={x0} y1={tMinY} x2={x1} y2={tMinY}
        stroke="#1A56DB" strokeWidth={1} strokeDasharray="4,4"
      />
      {/* Actual temperature line */}
      <Polyline
        points={points}
        fill="none"
        stroke="#1A56DB"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* X axis labels */}
      {xTicks.map((t, i) => (
        <SvgText
          key={i}
          x={toX(t)}
          y={H - PAD.bottom + 14}
          fontSize={9}
          fill="#6B7280"
          textAnchor="middle"
        >
          {dayjs(t).format('HH:mm')}
        </SvgText>
      ))}
      {/* Y axis labels */}
      {yTicks.map((v, i) => (
        <SvgText
          key={i}
          x={PAD.left - 4}
          y={toY(v) + 3}
          fontSize={9}
          fill="#6B7280"
          textAnchor="end"
        >
          {v.toFixed(1)}
        </SvgText>
      ))}
    </Svg>
  );
}

// ── Main screen ────────────────────────────────────────────────

function sampleTime(ts: UnitSample['ts']) {
  return typeof ts === 'number' ? dayjs.unix(ts) : dayjs(ts);
}

export default function UnitDetailScreen() {
  const { user } = useAuth();
  const route   = useRoute<any>();
  const unitId  = route.params?.unitId as number;

  const { data: unit, isLoading: unitLoading } = useQuery({
    queryKey: ['unit', unitId],
    queryFn:  () => unitsApi.get(String(unitId)),
    refetchInterval: query => query.state.data?.status === 'OFFLINE' ? 5000 : 10_000,
  });

  const { data: readings = [], isLoading: readingsLoading } = useQuery<UnitSample[]>({
    queryKey: ['readings', unitId],
    queryFn:  () => unitsApi.readings(unitId, 6),
    refetchInterval: query => query.state.data?.length === 0 ? 5000 : 30_000,
  });

  const { data: predictions = [] } = useQuery({
    queryKey: ['predictions', unitId],
    queryFn:  () => unitsApi.predictions(String(unitId)),
    refetchInterval: 60_000,
  });

  if (unitLoading || readingsLoading) {
    return <ActivityIndicator size="large" color="#1A56DB" style={{ flex: 1 }} />;
  }

  if (!unit) return <Text style={styles.error}>Unit not found.</Text>;

  const tMin = unit.minTemp ?? ((unit.targetTemp ?? 4) - 2);
  const tMax = unit.maxTemp ?? ((unit.targetTemp ?? 4) + 2);

  const latest = readings[0];

  const chartData = readings
    .slice()
    .reverse()
    .map(r => ({ x: sampleTime(r.ts).toDate(), y: r.temperature }));

  const pred30 = predictions.find((p: Prediction) => p.horizon === 30);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Header card */}
      <View style={styles.headerCard}>
        <Text style={styles.unitCode}>{unit.unitCode}</Text>
        <Text style={styles.unitSite}>{unit.site?.name ?? ''}</Text>
        <View style={styles.tempRow}>
          <View>
            <Text style={styles.tempValue}>
              {latest?.temperature != null ? `${latest.temperature.toFixed(1)} °C` : '— °C'}
            </Text>
            <Text style={styles.tempRange}>
              Allowed: {tMin} – {tMax} °C
            </Text>
          </View>
          {pred30 && (
            <View style={styles.predBox}>
              <Text style={styles.predLabel}>Pred. 30 min</Text>
              <Text style={[
                styles.predValue,
                pred30.confidence < 0.3 && { color: '#E02424' },
              ]}>
                {pred30.predictedTemp.toFixed(1)} °C
              </Text>
              <Text style={styles.predRisk}>
                {Math.round(pred30.confidence * 100)}% conf.
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Temperature chart — 6h */}
      <View style={styles.chartCard}>
        <Text style={styles.sectionTitle}>Temperature — Last 6 hours</Text>
        <TempChart data={chartData} tMin={tMin} tMax={tMax} />
      </View>

      {/* Current status */}
      <View style={styles.infoCard}>
        <Text style={styles.sectionTitle}>Current Status</Text>
        <Row label="Monitoring" value={{ ok: 'Nominal', OFFLINE: 'Offline', AT_RISK: 'At risk', EXCURSION: 'Excursion' }[unit.status]} />
        <Row label="Humidity"
             value={latest?.humidity != null ? `${latest.humidity.toFixed(0)} %` : '—'} />
        <Row label="Last reading"
             value={latest?.ts ? sampleTime(latest.ts).format('HH:mm:ss') : '—'} />
        <Row label="Unit type" value={unit.unitType ?? '—'} />
        <Row label="Target temp" value={unit.targetTemp != null ? `${unit.targetTemp} °C` : '—'} />
      </View>
      {user?.roles.includes('ADMIN') && <UnitAdminActions key={unit.id} unit={unit} />}
    </ScrollView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  content: { padding: 16, gap: 12 },
  headerCard: {
    backgroundColor: '#1A56DB', borderRadius: 20, padding: 20, marginBottom: 4,
  },
  unitCode: { fontSize: 24, fontWeight: '800', color: '#fff' },
  unitSite: { fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  tempRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  tempValue: { fontSize: 40, fontWeight: '800', color: '#fff' },
  tempRange: { fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 4 },
  predBox: { alignItems: 'flex-end' },
  predLabel: { fontSize: 11, color: 'rgba(255,255,255,0.7)' },
  predValue: { fontSize: 24, fontWeight: '700', color: '#fff' },
  predRisk: { fontSize: 12, color: 'rgba(255,255,255,0.75)' },
  chartCard: { backgroundColor: '#fff', borderRadius: 16, padding: 16, alignItems: 'center' },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#111928', marginBottom: 12 },
  noData: { color: '#9CA3AF', marginTop: 24, marginBottom: 24 },
  infoCard: { backgroundColor: '#fff', borderRadius: 16, padding: 16 },
  row: {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F3F4F6',
  },
  rowLabel: { fontSize: 14, color: '#6B7280' },
  rowValue: { fontSize: 14, fontWeight: '600', color: '#111928' },
  error: { flex: 1, textAlign: 'center', marginTop: 40, color: '#E02424' },
});
