import React from 'react';
import {
  View, Text, ScrollView, StyleSheet, ActivityIndicator,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { VictoryLine, VictoryChart, VictoryAxis } from 'victory-native';
import { useRoute } from '@react-navigation/native';
import dayjs from 'dayjs';
import { unitsApi } from '../services/api';
import type { Prediction, Reading } from '../types';

export default function UnitDetailScreen() {
  const route   = useRoute<any>();
  const unitId  = route.params?.unitId as string;

  const { data: unit, isLoading: unitLoading } = useQuery({
    queryKey: ['unit', unitId],
    queryFn:  () => unitsApi.get(unitId),
    refetchInterval: 10_000,
  });

  const { data: readings = [], isLoading: readingsLoading } = useQuery<Reading[]>({
    queryKey: ['readings', unitId],
    queryFn:  () => unitsApi.readings(unitId, 6),
    refetchInterval: 30_000,
  });

  const { data: predictions = [] } = useQuery({
    queryKey: ['predictions', unitId],
    queryFn:  () => unitsApi.predictions(unitId),
    refetchInterval: 60_000,
  });

  if (unitLoading || readingsLoading) {
    return <ActivityIndicator size="large" color="#1A56DB" style={{ flex: 1 }} />;
  }

  if (!unit) return <Text style={styles.error}>Unit not found.</Text>;

  const chartData = readings.map(r => ({
    x: dayjs(r.ts).toDate(),
    y: r.temperature,
  }));

  // Find the 30-min prediction
  const pred30 = predictions.find((p: Prediction) => p.horizonMin === 30);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Header card */}
      <View style={styles.headerCard}>
        <Text style={styles.unitCode}>{unit.code}</Text>
        <Text style={styles.unitSite}>{unit.siteName}</Text>
        <View style={styles.tempRow}>
          <View>
            <Text style={styles.tempValue}>
              {unit.lastTemperature?.toFixed(1) ?? '—'} °C
            </Text>
            <Text style={styles.tempRange}>
              Allowed: {unit.thresholdMin} – {unit.thresholdMax} °C
            </Text>
          </View>
          {pred30 && (
            <View style={styles.predBox}>
              <Text style={styles.predLabel}>Pred. 30 min</Text>
              <Text style={[
                styles.predValue,
                pred30.breachProbability > 0.7 && { color: '#E02424' },
              ]}>
                {pred30.predictedTemp.toFixed(1)} °C
              </Text>
              <Text style={styles.predRisk}>
                {Math.round(pred30.breachProbability * 100)}% risk
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Temperature chart — 6h */}
      <View style={styles.chartCard}>
        <Text style={styles.sectionTitle}>Temperature — Last 6 hours</Text>
        {chartData.length > 1 ? (
          <VictoryChart
            width={340}
            height={200}
            padding={{ top: 16, bottom: 40, left: 48, right: 16 }}
          >
            <VictoryAxis
              tickFormat={d => dayjs(d).format('HH:mm')}
              style={{ tickLabels: { fontSize: 10, fill: '#6B7280' } }}
            />
            <VictoryAxis
              dependentAxis
              style={{ tickLabels: { fontSize: 10, fill: '#6B7280' } }}
            />
            {/* Allowed range shading */}
            <VictoryLine
              data={[
                { x: chartData[0]?.x, y: unit.thresholdMax },
                { x: chartData[chartData.length - 1]?.x, y: unit.thresholdMax },
              ]}
              style={{ data: { stroke: '#E02424', strokeDasharray: '4,4', strokeWidth: 1 } }}
            />
            <VictoryLine
              data={[
                { x: chartData[0]?.x, y: unit.thresholdMin },
                { x: chartData[chartData.length - 1]?.x, y: unit.thresholdMin },
              ]}
              style={{ data: { stroke: '#1A56DB', strokeDasharray: '4,4', strokeWidth: 1 } }}
            />
            <VictoryLine
              data={chartData}
              style={{ data: { stroke: '#1A56DB', strokeWidth: 2 } }}
            />
          </VictoryChart>
        ) : (
          <Text style={styles.noData}>Not enough data for chart.</Text>
        )}
      </View>

      {/* Door events */}
      <View style={styles.infoCard}>
        <Text style={styles.sectionTitle}>Current Status</Text>
        <Row label="Door" value={unit.doorOpen ? '🔴 Open' : '✅ Closed'} />
        <Row label="Humidity" value={unit.lastHumidity ? `${unit.lastHumidity.toFixed(0)} %` : '—'} />
        <Row label="Last reading"
             value={unit.lastReadingAt ? dayjs(unit.lastReadingAt).format('HH:mm:ss') : '—'} />
      </View>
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
