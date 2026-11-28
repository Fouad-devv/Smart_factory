import React, { useEffect } from 'react';
import {
  View, Text, FlatList, StyleSheet, RefreshControl, ActivityIndicator,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import { unitsApi } from '../services/api';
import { wsClient } from '../services/websocket';
import { useAuth } from '../auth/AuthContext';
import UnitCard from '../components/UnitCard';
import type { ColdUnit } from '../types';

export default function DashboardScreen() {
  const { accessToken }  = useAuth();
  const navigation       = useNavigation<any>();
  const queryClient      = useQueryClient();

  const { data: units, isLoading, refetch } = useQuery<ColdUnit[]>({
    queryKey: ['units'],
    queryFn:  unitsApi.list,
    refetchInterval: 30_000,
  });

  // Connect once when authenticated
  useEffect(() => {
    if (!accessToken) return;
    wsClient.connect(accessToken);
    return () => wsClient.disconnect();
  }, [accessToken]);

  // Subscribe to live unit updates — wsClient deduplicates by destination
  useEffect(() => {
    if (!units) return;
    units.forEach(unit => {
      wsClient.onUnitUpdate(unit.id, updated => {
        queryClient.setQueryData<ColdUnit[]>(['units'], prev =>
          prev?.map(u => (u.id === updated.id ? updated : u))
        );
      });
    });
  }, [units, queryClient]);

  const openUnits = units?.filter(u => u.status === 'EXCURSION').length ?? 0;
  const atRisk    = units?.filter(u => u.status === 'AT_RISK').length ?? 0;
  const offline   = units?.filter(u => u.status === 'OFFLINE').length ?? 0;

  return (
    <View style={styles.container}>
      <View style={styles.kpiRow}>
        <Kpi label="Excursions" value={openUnits} color="#E02424" />
        <Kpi label="At Risk"    value={atRisk}    color="#D97706" />
        <Kpi label="Offline"    value={offline}   color="#6B7280" />
        <Kpi label="Total"      value={units?.length ?? 0} color="#1A56DB" />
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" color="#1A56DB" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={units}
          keyExtractor={u => u.id}
          renderItem={({ item }) => (
            <UnitCard
              unit={item}
              onPress={() => navigation.navigate('UnitDetail', { unitId: item.id })}
            />
          )}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor="#1A56DB" />
          }
          ListEmptyComponent={
            <Text style={styles.empty}>No units assigned to your account.</Text>
          }
        />
      )}
    </View>
  );
}

function Kpi({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={[styles.kpiValue, { color }]}>{value}</Text>
      <Text style={styles.kpiLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  kpiRow: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    paddingVertical: 16,
    paddingHorizontal: 8,
    marginBottom: 8,
    elevation: 2,
  },
  kpi: { flex: 1, alignItems: 'center' },
  kpiValue: { fontSize: 28, fontWeight: '800' },
  kpiLabel: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  list: { padding: 16 },
  empty: { textAlign: 'center', color: '#9CA3AF', marginTop: 40, fontSize: 15 },
});
