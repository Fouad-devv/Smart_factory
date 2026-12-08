import React from 'react';
import {
  View, Text, FlatList, StyleSheet, RefreshControl, ActivityIndicator, TouchableOpacity,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthContext';
import { unitsApi } from '../services/api';
import type { ColdUnit } from '../types';

const BRAND = '#1A56DB';

const STATUS_CFG: Record<string, { label: string; color: string; bg: string }> = {
  ok:        { label: 'Nominal',   color: '#057A55', bg: '#ECFDF5' },
  AT_RISK:   { label: 'At Risk',   color: '#D97706', bg: '#FFFBEB' },
  EXCURSION: { label: 'Excursion', color: '#E02424', bg: '#FEF2F2' },
  OFFLINE:   { label: 'Offline',   color: '#6B7280', bg: '#F9FAFB' },
};

const UNIT_TYPE_ICON: Record<string, string> = {
  freezer:         'snow-outline',
  refrigerator:    'thermometer-outline',
  truck:           'car-outline',
  vehicle:         'car-outline',
  controlled_room: 'business-outline',
};

function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CFG[status] ?? { label: status, color: '#6B7280', bg: '#F9FAFB' };
  return (
    <View style={[styles.badge, { backgroundColor: cfg.bg }]}>
      <Text style={[styles.badgeText, { color: cfg.color }]}>{cfg.label}</Text>
    </View>
  );
}

function UnitRow({ unit, onPress }: { unit: ColdUnit; onPress: () => void }) {
  const cfg = STATUS_CFG[unit.status] ?? STATUS_CFG.OFFLINE;
  const iconName = UNIT_TYPE_ICON[unit.unitType] ?? 'cube-outline';
  return (
    <TouchableOpacity style={[styles.card, { borderLeftColor: cfg.color }]} onPress={onPress} activeOpacity={0.8}>
      <View style={styles.row}>
        <View style={[styles.iconWrap, { backgroundColor: cfg.color + '18' }]}>
          <Ionicons name={iconName as any} size={20} color={cfg.color} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.unitName} numberOfLines={1}>{unit.name}</Text>
          <Text style={styles.unitCode}>{unit.unitCode}{unit.site ? ` · ${unit.site.name}` : ''}</Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <StatusBadge status={unit.status} />
          {unit.targetTemp != null && (
            <Text style={styles.target}>{unit.targetTemp}°C</Text>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

export default function UnitsScreen() {
  const { user } = useAuth();
  const navigation = useNavigation<any>();

  const { data: units = [], isLoading, refetch } = useQuery<ColdUnit[]>({
    queryKey: ['units'],
    queryFn:  unitsApi.list,
    refetchInterval: 30_000,
  });

  if (isLoading) {
    return <ActivityIndicator size="large" color={BRAND} style={{ flex: 1 }} />;
  }

  return (
    <FlatList
      data={units}
      keyExtractor={u => String(u.id)}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={isLoading} onRefresh={async () => { await refetch(); }} tintColor={BRAND} />}
      ListHeaderComponent={user?.roles.includes('ADMIN') ? (
        <TouchableOpacity accessibilityRole="button" style={styles.addButton} onPress={() => navigation.navigate('AddUnit')}>
          <Text style={styles.addLabel}>Add unit</Text>
        </TouchableOpacity>
      ) : undefined}
      renderItem={({ item }) => (
        <UnitRow
          unit={item}
          onPress={() => navigation.navigate('UnitDetail', { unitId: item.id })}
        />
      )}
      ListEmptyComponent={
        <Text style={styles.empty}>No units found.</Text>
      }
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, backgroundColor: '#F3F4F6' },
  addButton: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44, paddingHorizontal: 16, marginBottom: 12, borderRadius: 10, backgroundColor: BRAND },
  addLabel: { color: 'white', fontWeight: '700' },
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 14,
    marginBottom: 10, borderLeftWidth: 4,
    elevation: 2, shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.07, shadowRadius: 4,
  },
  row:      { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconWrap: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  unitName: { fontSize: 15, fontWeight: '700', color: '#111928' },
  unitCode: { fontSize: 12, color: '#9CA3AF', marginTop: 1 },
  target:   { fontSize: 11, color: '#6B7280' },
  badge:    { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText:{ fontSize: 11, fontWeight: '700' },
  empty:    { textAlign: 'center', color: '#9CA3AF', marginTop: 60, fontSize: 15 },
});
