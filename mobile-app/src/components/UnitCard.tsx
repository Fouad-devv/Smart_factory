import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import type { ColdUnit } from '../types';

const STATUS_COLOR: Record<string, string> = {
  COMPLIANT: '#057A55',
  AT_RISK:   '#D97706',
  EXCURSION: '#E02424',
  OFFLINE:   '#6B7280',
};

const STATUS_LABEL: Record<string, string> = {
  COMPLIANT: 'Compliant',
  AT_RISK:   'At Risk',
  EXCURSION: 'Excursion',
  OFFLINE:   'Offline',
};

interface Props {
  unit: ColdUnit;
  onPress: () => void;
}

export default function UnitCard({ unit, onPress }: Props) {
  const color = STATUS_COLOR[unit.status] ?? '#6B7280';
  const riskPct = Math.round(unit.aiRiskScore * 100);

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.8}>
      <View style={styles.header}>
        <View>
          <Text style={styles.code}>{unit.code}</Text>
          <Text style={styles.site}>{unit.siteName}</Text>
        </View>
        <View style={[styles.badge, { backgroundColor: color + '20', borderColor: color }]}>
          <Text style={[styles.badgeText, { color }]}>{STATUS_LABEL[unit.status]}</Text>
        </View>
      </View>

      <View style={styles.row}>
        <Metric
          label="Temperature"
          value={unit.lastTemperature != null ? `${unit.lastTemperature.toFixed(1)} °C` : '—'}
          alert={unit.status === 'EXCURSION'}
        />
        <Metric
          label="Humidity"
          value={unit.lastHumidity != null ? `${unit.lastHumidity.toFixed(0)} %` : '—'}
        />
        <Metric label="Door" value={unit.doorOpen ? 'Open 🔴' : 'Closed ✅'} />
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerLabel}>AI breach risk (30 min)</Text>
        <View style={styles.progressBar}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${riskPct}%`,
                backgroundColor: riskPct > 70 ? '#E02424' : riskPct > 40 ? '#D97706' : '#057A55',
              },
            ]}
          />
        </View>
        <Text style={[styles.riskPct, { color }]}>{riskPct}%</Text>
      </View>
    </TouchableOpacity>
  );
}

function Metric({ label, value, alert }: { label: string; value: string; alert?: boolean }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, alert && { color: '#E02424', fontWeight: '700' }]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  code: { fontSize: 18, fontWeight: '700', color: '#111928' },
  site: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  badge: {
    borderRadius: 20, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4,
  },
  badgeText: { fontSize: 12, fontWeight: '600' },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  metric: { alignItems: 'center', flex: 1 },
  metricLabel: { fontSize: 11, color: '#9CA3AF', marginBottom: 4 },
  metricValue: { fontSize: 16, fontWeight: '600', color: '#111928' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  footerLabel: { fontSize: 11, color: '#6B7280', flex: 1 },
  progressBar: {
    flex: 2, height: 6, backgroundColor: '#E5E7EB', borderRadius: 3, overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 3 },
  riskPct: { fontSize: 12, fontWeight: '700', width: 36, textAlign: 'right' },
});
