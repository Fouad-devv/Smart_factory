import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { useAuth } from '../auth/AuthContext';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { ROLE_LABEL } from '../types';

export default function ProfileScreen() {
  const navigation = useNavigation<NavigationProp<{ AddUser: undefined }>>();
  const { user, logout } = useAuth();
  if (!user) return null;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>
          {user.preferred_username.charAt(0).toUpperCase()}
        </Text>
      </View>

      <Text style={styles.name}>{user.preferred_username}</Text>
      <Text style={styles.email}>{user.email}</Text>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Roles</Text>
        {user.roles.map(role => (
          <View key={role} style={styles.chip}>
            <Text style={styles.chipText}>{ROLE_LABEL[role] ?? role}</Text>
          </View>
        ))}
      </View>

      {user.assigned_units.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Assigned Units</Text>
          <View style={styles.unitsRow}>
            {user.assigned_units.map(unit => (
              <View key={unit} style={styles.unitChip}>
                <Text style={styles.unitChipText}>{unit}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {user.roles.includes('ADMIN') && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Administration</Text>
          <TouchableOpacity accessibilityRole="button" style={styles.chip} onPress={() => navigation.navigate('AddUser')}>
            <Text style={styles.chipText}>Add user</Text>
          </TouchableOpacity>
        </View>
      )}

      <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
        <Text style={styles.logoutText}>Sign Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  content: { padding: 24, alignItems: 'center' },
  avatar: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: '#1A56DB', justifyContent: 'center', alignItems: 'center',
    marginBottom: 16,
  },
  avatarText: { fontSize: 32, fontWeight: '800', color: '#fff' },
  name: { fontSize: 22, fontWeight: '700', color: '#111928' },
  email: { fontSize: 14, color: '#6B7280', marginTop: 4 },
  section: { width: '100%', marginTop: 28 },
  sectionTitle: {
    fontSize: 13, fontWeight: '700', color: '#9CA3AF',
    textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12,
  },
  chip: {
    backgroundColor: '#EFF6FF', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10,
    marginBottom: 8,
  },
  chipText: { fontSize: 14, color: '#1A56DB', fontWeight: '600' },
  unitsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  unitChip: {
    backgroundColor: '#F0FDF4', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8,
    borderWidth: 1, borderColor: '#BBF7D0',
  },
  unitChipText: { fontSize: 14, color: '#057A55', fontWeight: '600' },
  logoutBtn: {
    marginTop: 48, backgroundColor: '#FEF2F2', borderRadius: 14,
    paddingVertical: 16, paddingHorizontal: 48, borderWidth: 1, borderColor: '#FCA5A5',
  },
  logoutText: { fontSize: 16, color: '#E02424', fontWeight: '700' },
});
