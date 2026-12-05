import React, { useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet, Modal,
  TextInput, Alert, ActivityIndicator,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { alertsApi } from '../services/api';
import type { Alert as ColdAlert } from '../types';

dayjs.extend(relativeTime);

// Backend sends ts as epoch seconds (same as readings), not milliseconds.
function fromNow(ts: string | number): string {
  return dayjs.unix(Number(ts)).fromNow();
}

const SEVERITY_COLOR: Record<string, string> = {
  LOW:      '#057A55',
  MEDIUM:   '#D97706',
  HIGH:     '#E02424',
  CRITICAL: '#7C3AED',
};
const TYPE_ICON: Record<string, string> = {
  TEMPERATURE_EXCURSION: 'thermometer-outline',
  PREDICTIVE:            'analytics-outline',
  OFFLINE:               'wifi-outline',
  ANOMALY:               'warning-outline',
};

export default function AlertsScreen() {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<ColdAlert | null>(null);
  const [action, setAction]     = useState('');

  const { data: alerts = [], isLoading } = useQuery<ColdAlert[]>({
    queryKey: ['alerts'],
    queryFn:  () => alertsApi.list('OPEN'),
    refetchInterval: 15_000,
  });

  const ack = useMutation({
    mutationFn: ({ id, text }: { id: number; text: string }) =>
      alertsApi.acknowledge(String(id), text),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      setSelected(null);
      setAction('');
    },
  });

  function openAck(alert: ColdAlert) {
    setSelected(alert);
    setAction('');
  }

  function submit() {
    if (!action.trim()) {
      Alert.alert('Required', 'Please describe the corrective action taken.');
      return;
    }
    ack.mutate({ id: selected!.id, text: action });
  }

  if (isLoading) {
    return <ActivityIndicator size="large" color="#1A56DB" style={{ flex: 1 }} />;
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={alerts}
        keyExtractor={a => String(a.id)}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() => openAck(item)}
            activeOpacity={0.8}
          >
            <View style={styles.cardHeader}>
              <View style={styles.iconWrap}>
                <Ionicons
                  name={(TYPE_ICON[item.alertType] ?? 'notifications-outline') as any}
                  size={22}
                  color={SEVERITY_COLOR[item.severity] ?? '#6B7280'}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.unit}>{item.unitCode ?? `Unit #${item.unitId}`}</Text>
                <Text style={styles.message} numberOfLines={2}>{item.message}</Text>
              </View>
              <View style={[
                styles.severity,
                { backgroundColor: SEVERITY_COLOR[item.severity] + '20',
                  borderColor: SEVERITY_COLOR[item.severity] }
              ]}>
                <Text style={[styles.severityText, { color: SEVERITY_COLOR[item.severity] }]}>
                  {item.severity}
                </Text>
              </View>
            </View>
            <Text style={styles.time}>{fromNow(item.ts)}</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <Text style={styles.empty}>No open alerts — all clear ✅</Text>
        }
      />

      {/* Acknowledge modal */}
      <Modal visible={!!selected} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Acknowledge Alert</Text>
            <Text style={styles.modalSub}>
              {selected?.unitCode ?? `Unit #${selected?.unitId}`} — {selected?.message}
            </Text>
            <Text style={styles.inputLabel}>Corrective action taken *</Text>
            <TextInput
              style={styles.input}
              value={action}
              onChangeText={setAction}
              placeholder="Describe the corrective action…"
              multiline
              numberOfLines={4}
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setSelected(null)}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.ackBtn}
                onPress={submit}
                disabled={ack.isPending}
              >
                <Text style={styles.ackText}>
                  {ack.isPending ? 'Sending…' : 'Acknowledge'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  list: { padding: 16 },
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 10,
    elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08, shadowRadius: 4,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  iconWrap: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center' },
  unit: { fontSize: 15, fontWeight: '700', color: '#111928' },
  message: { fontSize: 13, color: '#4B5563', marginTop: 4, lineHeight: 18 },
  severity: {
    borderRadius: 12, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 3,
  },
  severityText: { fontSize: 11, fontWeight: '600' },
  time: { fontSize: 12, color: '#9CA3AF', marginTop: 10 },
  empty: { textAlign: 'center', color: '#9CA3AF', marginTop: 60, fontSize: 16 },
  overlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end',
  },
  modal: {
    backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: 24, paddingBottom: 40,
  },
  modalTitle: { fontSize: 20, fontWeight: '700', color: '#111928', marginBottom: 8 },
  modalSub: { fontSize: 14, color: '#6B7280', marginBottom: 20 },
  inputLabel: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 8 },
  input: {
    borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 12,
    padding: 12, fontSize: 14, color: '#111928', textAlignVertical: 'top',
    minHeight: 100, marginBottom: 20,
  },
  modalBtns: { flexDirection: 'row', gap: 12 },
  cancelBtn: {
    flex: 1, borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 12,
    paddingVertical: 14, alignItems: 'center',
  },
  cancelText: { fontSize: 15, color: '#6B7280', fontWeight: '600' },
  ackBtn: {
    flex: 2, backgroundColor: '#1A56DB', borderRadius: 12,
    paddingVertical: 14, alignItems: 'center',
  },
  ackText: { fontSize: 15, color: '#fff', fontWeight: '700' },
});
