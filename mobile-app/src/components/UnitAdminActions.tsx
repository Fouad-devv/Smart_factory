import React, { useState } from 'react';
import { ActivityIndicator, Button, Modal, StyleSheet, Text, View } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminUnitsApi, unitsApi } from '../services/api';
import type { ColdUnit } from '../types';

export default function UnitAdminActions({ unit }: { unit: ColdUnit }) {
  const navigation = useNavigation<NavigationProp<{ Main: { screen: 'Units' } }>>();
  const client = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const offline = unit.status === 'OFFLINE';
  const sensors = useQuery({
    queryKey: ['unit-sensors', unit.id], queryFn: () => unitsApi.sensors(unit.id),
    enabled: offline, refetchInterval: offline ? 5000 : false,
  });
  const activate = useMutation({
    mutationFn: adminUnitsApi.activate, retry: false,
    onSettled: () => client.invalidateQueries({ queryKey: ['unit-sensors', unit.id] }),
  });
  const remove = useMutation({
    mutationFn: adminUnitsApi.remove, retry: false,
    onSuccess: (_result, id) => {
      client.setQueryData<ColdUnit[]>(['units'], items => items?.filter(item => item.id !== id));
      setConfirming(false);
      if (navigation.isFocused()) navigation.navigate('Main', { screen: 'Units' });
      for (const key of ['unit', 'unit-sensors', 'readings', 'predictions']) {
        client.removeQueries({ queryKey: [key, id] });
      }
      void client.invalidateQueries({ queryKey: ['units'] });
      void client.invalidateQueries({ queryKey: ['admin-users'] });
    },
  });
  const waiting = sensors.data?.some(s => s.simulatorManaged && !s.lastEvent);

  return (
    <View style={styles.card}>
      {offline && (sensors.isPending ? <ActivityIndicator accessibilityLabel="Loading sensors" /> : sensors.isError ?
        <Button title="Retry loading sensors" onPress={() => sensors.refetch()} /> : sensors.data.length === 0 ?
        <>
          <Text>Activation creates a simulated temperature and humidity sensor.</Text>
          <Button title={activate.isPending ? 'Activating…' : 'Activate unit'} disabled={activate.isPending || remove.isPending}
            onPress={() => activate.mutate(unit.id)} />
        </> : waiting ? <Text accessibilityLiveRegion="polite">Waiting for the first sensor reading…</Text> : null)}
      {offline && activate.isError && <Text accessibilityRole="alert" style={styles.error}>Could not confirm activation. Check the sensor status before retrying.</Text>}
      <Button title="Delete unit" color="#B91C1C" disabled={activate.isPending || remove.isPending}
        onPress={() => { remove.reset(); setConfirming(true); }} />
      <Modal visible={confirming} transparent animationType="fade" onRequestClose={() => { if (!remove.isPending) setConfirming(false); }}>
        <View style={styles.backdrop}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text accessibilityRole="header" style={styles.title}>Delete {unit.name} ({unit.unitCode})?</Text>
            <Text>Monitoring will stop and user assignments will be removed. Past readings and audit history will be kept. This unit code cannot be reused.</Text>
            {remove.isError && <Text accessibilityRole="alert" style={styles.error}>Could not confirm deletion. Check the Units list before retrying.</Text>}
            <Button title="Cancel" disabled={remove.isPending} onPress={() => setConfirming(false)} />
            <Button title={remove.isPending ? 'Deleting…' : 'Confirm deletion'} color="#B91C1C" disabled={remove.isPending}
              onPress={() => remove.mutate(unit.id)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 12, backgroundColor: 'white', borderRadius: 16 },
  backdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.45)' },
  dialog: { backgroundColor: 'white', padding: 20, gap: 14, borderRadius: 16, width: '100%', maxWidth: 440, alignSelf: 'center' },
  title: { fontSize: 18, fontWeight: '700', color: '#111928' },
  error: { color: '#B91C1C' },
});
