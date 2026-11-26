import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ScrollView, ActivityIndicator, Alert,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { lotsApi } from '../services/api';
import { useAuth } from '../auth/AuthContext';
import type { Lot } from '../types';

type RouteParams = { lot: Lot };

const STATUS_COLORS: Record<string, string> = {
  ok: '#22c55e', in_review: '#f59e0b', released: '#3b82f6', rejected: '#ef4444',
};

export default function QualityDecisionScreen() {
  const navigation  = useNavigation();
  const route       = useRoute<RouteProp<{ QualityDecision: RouteParams }, 'QualityDecision'>>();
  const { lot }     = route.params;
  const { user }    = useAuth();
  const queryClient = useQueryClient();

  const [comment, setComment] = useState('');

  const isQualityManager = user?.roles.includes('QUALITY_MANAGER') || user?.roles.includes('ADMIN');

  const { mutate: decide, isPending } = useMutation({
    mutationFn: ({ decision }: { decision: 'released' | 'rejected' }) =>
      lotsApi.applyQualityDecision(lot.id, decision, comment),
    onSuccess: (_, { decision }) => {
      queryClient.invalidateQueries({ queryKey: ['lot-barcode'] });
      Alert.alert(
        'Decision recorded',
        `Lot ${lot.name} has been ${decision === 'released' ? 'released' : 'rejected'} in Odoo.`,
        [{ text: 'OK', onPress: () => navigation.goBack() }],
      );
    },
    onError: () => {
      Alert.alert('Error', 'Failed to apply quality decision. Please try again.');
    },
  });

  const confirmDecision = (decision: 'released' | 'rejected') => {
    if (!comment.trim()) {
      Alert.alert('Comment required', 'Please enter a justification for your decision.');
      return;
    }
    Alert.alert(
      decision === 'released' ? 'Release lot?' : 'Reject lot?',
      `${decision === 'released'
        ? 'The lot will be released for distribution.'
        : 'The lot will be rejected and marked for disposal.'
      }\n\nLot: ${lot.name}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: decision === 'released' ? 'Release' : 'Reject',
          style: decision === 'rejected' ? 'destructive' : 'default',
          onPress: () => decide({ decision }) },
      ],
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Lot summary */}
      <View style={styles.lotCard}>
        <Text style={styles.lotName}>{lot.name}</Text>
        <Text style={styles.productName}>{lot.productName}</Text>
        <View style={[styles.statusBadge, { backgroundColor: STATUS_COLORS[lot.qualityStatus] }]}>
          <Text style={styles.statusText}>{lot.qualityStatus.replace('_', ' ').toUpperCase()}</Text>
        </View>
        <View style={styles.infoGrid}>
          <InfoRow label="Expiration"  value={lot.expirationDate ?? 'N/A'} />
          <InfoRow label="Excursions"  value={String(lot.excursionCount)} />
          <InfoRow label="Location"    value={lot.locationCode} />
        </View>
      </View>

      {!isQualityManager && (
        <View style={styles.restrictedBox}>
          <Text style={styles.restrictedText}>
            Only Quality Managers can make quality decisions.
          </Text>
        </View>
      )}

      {isQualityManager && (
        <>
          <Text style={styles.sectionTitle}>Quality Decision</Text>
          <Text style={styles.sectionSubtitle}>
            Your decision will be applied immediately in Odoo and cannot be undone.
          </Text>

          <Text style={styles.label}>Justification / Comment *</Text>
          <TextInput
            style={styles.textInput}
            value={comment}
            onChangeText={setComment}
            placeholder="Describe the reason for your decision..."
            placeholderTextColor="#64748b"
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />

          {isPending ? (
            <ActivityIndicator size="large" color="#6366f1" style={{ marginTop: 24 }} />
          ) : (
            <View style={styles.decisionButtons}>
              <TouchableOpacity
                style={[styles.decisionBtn, styles.releaseBtn]}
                onPress={() => confirmDecision('released')}
              >
                <Text style={styles.decisionBtnText}>Release Lot</Text>
                <Text style={styles.decisionBtnSub}>Allow distribution</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.decisionBtn, styles.rejectBtn]}
                onPress={() => confirmDecision('rejected')}
              >
                <Text style={styles.decisionBtnText}>Reject Lot</Text>
                <Text style={styles.decisionBtnSub}>Mark for disposal</Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  content: { padding: 20, gap: 20 },
  lotCard: { backgroundColor: '#1e293b', borderRadius: 16, padding: 20, gap: 10 },
  lotName: { color: '#f8fafc', fontSize: 20, fontWeight: '700' },
  productName: { color: '#94a3b8', fontSize: 14 },
  statusBadge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  statusText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  infoGrid: { gap: 6, marginTop: 4 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between' },
  infoLabel: { color: '#64748b', fontSize: 13 },
  infoValue: { color: '#e2e8f0', fontSize: 13, fontWeight: '500' },
  restrictedBox: {
    backgroundColor: '#1e1e2e', borderRadius: 12, padding: 20,
    borderWidth: 1, borderColor: '#334155', alignItems: 'center',
  },
  restrictedText: { color: '#94a3b8', textAlign: 'center', fontSize: 14 },
  sectionTitle: { color: '#f1f5f9', fontSize: 18, fontWeight: '700' },
  sectionSubtitle: { color: '#64748b', fontSize: 13, marginTop: -12 },
  label: { color: '#cbd5e1', fontSize: 14, fontWeight: '600' },
  textInput: {
    backgroundColor: '#1e293b', borderRadius: 12, padding: 14,
    color: '#f1f5f9', fontSize: 14, minHeight: 100,
    borderWidth: 1, borderColor: '#334155',
  },
  decisionButtons: { flexDirection: 'row', gap: 12 },
  decisionBtn: {
    flex: 1, borderRadius: 14, padding: 18, alignItems: 'center', gap: 4,
  },
  releaseBtn: { backgroundColor: '#064e3b', borderWidth: 1, borderColor: '#10b981' },
  rejectBtn: { backgroundColor: '#450a0a', borderWidth: 1, borderColor: '#ef4444' },
  decisionBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  decisionBtnSub: { color: '#94a3b8', fontSize: 12 },
});
