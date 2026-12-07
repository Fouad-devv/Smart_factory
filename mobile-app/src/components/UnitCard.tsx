import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import type { ColdUnit } from '../types';

const STATUS_COLOR: Record<string, string> = {
  ok:        '#057A55',
  AT_RISK:   '#D97706',
  EXCURSION: '#E02424',
  OFFLINE:   '#6B7280',
};

const STATUS_LABEL: Record<string, string> = {
  ok:        'Compliant',
  AT_RISK:   'At Risk',
  EXCURSION: 'Excursion',
  OFFLINE:   'Offline',
};

interface Props {
  unit: ColdUnit;
  onPress: () => void;
}

export default function UnitCard({ unit, onPress }: Props) {
  const color  = STATUS_COLOR[unit.status] ?? '#6B7280';
  const tMin   = unit.minTemp ?? ((unit.targetTemp ?? 4) - 2);
  const tMax   = unit.maxTemp ?? ((unit.targetTemp ?? 4) + 2);

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.8}>
      <View style={styles.header}>
        <View>
          <Text style={styles.code}>{unit.unitCode}</Text>
          <Text style={styles.site}>{unit.site?.name ?? ''}</Text>
        </View>
        <View style={[styles.badge, { backgroundColor: color + '20', borderColor: color }]}>
          <Text style={[styles.badgeText, { color }]}>
            {STATUS_LABEL[unit.status] ?? unit.status}
          </Text>
        </View>
      </View>

      <View style={styles.row}>
        <Metric label="Type"   value={unit.unitType ?? '—'} />
        <Metric label="Target" value={`${unit.targetTemp ?? '—'} °C`} />
        <Metric label="Range"  value={`${tMin} – ${tMax} °C`} />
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
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  metric: { alignItems: 'center', flex: 1 },
  metricLabel: { fontSize: 11, color: '#9CA3AF', marginBottom: 4 },
  metricValue: { fontSize: 15, fontWeight: '600', color: '#111928' },
});
