import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { Camera, CameraView, BarcodeScanningResult } from 'expo-camera';
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { lotsApi } from '../services/api';

type LotSummary = {
  id: number;
  name: string;
  productName: string;
  qualityStatus: 'ok' | 'in_review' | 'released' | 'rejected';
  expirationDate: string | null;
  excursionCount: number;
};

const STATUS_COLORS: Record<string, string> = {
  ok: '#22c55e',
  in_review: '#f59e0b',
  released: '#3b82f6',
  rejected: '#ef4444',
};

export default function ScanLotScreen() {
  const navigation = useNavigation();
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [scannedCode, setScannedCode] = useState<string | null>(null);
  const [scanning, setScanning] = useState(true);

  useEffect(() => {
    Camera.requestCameraPermissionsAsync().then(({ status }) => {
      setHasPermission(status === 'granted');
    });
  }, []);

  const { data: lot, isLoading, isError } = useQuery<LotSummary>({
    queryKey: ['lot', scannedCode],
    queryFn: async () => {
      const res = await lotsApi.get<LotSummary>(`/by-barcode/${encodeURIComponent(scannedCode!)}`);
      return res.data;
    },
    enabled: !!scannedCode,
    retry: false,
  });

  const handleBarCodeScanned = ({ data }: BarcodeScanningResult) => {
    if (!scanning) return;
    setScanning(false);
    setScannedCode(data);
  };

  const handleRescan = () => {
    setScannedCode(null);
    setScanning(true);
  };

  if (hasPermission === null) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#6366f1" />
      </View>
    );
  }

  if (hasPermission === false) {
    return (
      <View style={styles.centered}>
        <Text style={styles.permissionText}>Camera permission is required to scan lot barcodes.</Text>
        <TouchableOpacity
          style={styles.button}
          onPress={() => Camera.requestCameraPermissionsAsync()}
        >
          <Text style={styles.buttonText}>Grant Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {scanning ? (
        <View style={styles.scanContainer}>
          <CameraView
            style={StyleSheet.absoluteFillObject}
            onBarcodeScanned={handleBarCodeScanned}
            barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'ean13', 'ean8'] }}
          />
          <View style={styles.overlay}>
            <View style={styles.scanFrame} />
            <Text style={styles.scanHint}>Point at a lot QR code or barcode</Text>
          </View>
        </View>
      ) : (
        <View style={styles.resultContainer}>
          {isLoading && (
            <View style={styles.centered}>
              <ActivityIndicator size="large" color="#6366f1" />
              <Text style={styles.loadingText}>Looking up lot…</Text>
            </View>
          )}

          {isError && (
            <View style={styles.errorBox}>
              <Text style={styles.errorTitle}>Lot not found</Text>
              <Text style={styles.errorCode}>{scannedCode}</Text>
              <TouchableOpacity style={styles.button} onPress={handleRescan}>
                <Text style={styles.buttonText}>Scan Again</Text>
              </TouchableOpacity>
            </View>
          )}

          {lot && (
            <View style={styles.lotCard}>
              <Text style={styles.lotName}>{lot.name}</Text>
              <Text style={styles.productName}>{lot.productName}</Text>

              <View style={[styles.statusBadge, { backgroundColor: STATUS_COLORS[lot.qualityStatus] }]}>
                <Text style={styles.statusText}>{lot.qualityStatus.replace('_', ' ').toUpperCase()}</Text>
              </View>

              <View style={styles.infoGrid}>
                <InfoRow label="Expiration" value={lot.expirationDate ?? 'N/A'} />
                <InfoRow label="Excursions" value={String(lot.excursionCount)} />
              </View>

              <View style={styles.actions}>
                <TouchableOpacity
                  style={styles.button}
                  onPress={() =>
                    (navigation as any).navigate('LotDetail', { lotId: lot.id })
                  }
                >
                  <Text style={styles.buttonText}>View Full Detail</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.button, styles.secondaryButton]} onPress={handleRescan}>
                  <Text style={[styles.buttonText, styles.secondaryButtonText]}>Scan Another</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      )}
    </View>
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
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0f172a' },
  scanContainer: { flex: 1, position: 'relative' },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanFrame: {
    width: 240,
    height: 240,
    borderWidth: 2,
    borderColor: '#6366f1',
    borderRadius: 12,
    backgroundColor: 'transparent',
  },
  scanHint: { color: '#fff', marginTop: 16, fontSize: 14 },
  resultContainer: { flex: 1, padding: 24, justifyContent: 'center' },
  loadingText: { color: '#94a3b8', marginTop: 12, fontSize: 14 },
  errorBox: { alignItems: 'center', gap: 12 },
  errorTitle: { color: '#ef4444', fontSize: 18, fontWeight: '600' },
  errorCode: { color: '#94a3b8', fontSize: 12 },
  lotCard: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 20,
    gap: 12,
  },
  lotName: { color: '#f8fafc', fontSize: 22, fontWeight: '700' },
  productName: { color: '#94a3b8', fontSize: 14 },
  statusBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  statusText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  infoGrid: { gap: 8 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between' },
  infoLabel: { color: '#64748b', fontSize: 14 },
  infoValue: { color: '#e2e8f0', fontSize: 14, fontWeight: '500' },
  actions: { gap: 10, marginTop: 8 },
  button: {
    backgroundColor: '#6366f1',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 10,
    alignItems: 'center',
  },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  secondaryButton: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#475569' },
  secondaryButtonText: { color: '#94a3b8' },
  permissionText: { color: '#94a3b8', textAlign: 'center', marginBottom: 16, paddingHorizontal: 24 },
});
