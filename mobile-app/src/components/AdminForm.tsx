import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';

export function Choice({ label, checked, multiple, onPress }: {
  label: string; checked: boolean; multiple?: boolean; onPress: () => void;
}) {
  return (
    <TouchableOpacity accessibilityRole={multiple ? 'checkbox' : 'radio'} accessibilityLabel={label}
      accessibilityState={{ checked }} onPress={onPress} style={[styles.choice, checked && styles.selected]}>
      <Text style={[styles.choiceLabel, checked && styles.selectedLabel]}>{checked ? '✓  ' : ''}{label}</Text>
    </TouchableOpacity>
  );
}

export const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  content: { padding: 16, paddingBottom: 32, gap: 16 },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 16, gap: 10 },
  title: { fontSize: 20, fontWeight: '700', color: '#111928' },
  label: { marginVertical: 4, fontSize: 15, fontWeight: '600', color: '#111928' },
  input: { borderWidth: 1, borderColor: '#9CA3AF', borderRadius: 8, paddingHorizontal: 12, minHeight: 44, color: '#111928' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { justifyContent: 'center', minHeight: 44, maxWidth: '100%', paddingHorizontal: 12,
    borderRadius: 8, borderWidth: 1, borderColor: '#D1D5DB' },
  selected: { backgroundColor: '#EFF6FF', borderColor: '#1A56DB' },
  choiceLabel: { color: '#374151' },
  selectedLabel: { color: '#1A56DB', fontWeight: '600' },
  button: { backgroundColor: '#1A56DB', alignItems: 'center', padding: 14, borderRadius: 10 },
  buttonLabel: { color: '#fff', fontWeight: '700', fontSize: 16 },
  disabled: { opacity: 0.45 },
  error: { color: '#B91C1C' },
});
