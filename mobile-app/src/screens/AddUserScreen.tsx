import React, { useRef, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet,
  Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useMutation, useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { createUser, unitsApi } from '../services/api';
import { ROLE_LABEL, type UserRole } from '../types';

const fields = {
  firstName: 'First name',
  lastName: 'Last name',
  username: 'Username',
  email: 'Email',
} as const;
const fieldKeys = Object.keys(fields) as (keyof typeof fields)[];
const roles = Object.keys(ROLE_LABEL) as UserRole[];

function Choice({ label, checked, multiple, onPress }: {
  label: string; checked: boolean; multiple?: boolean; onPress: () => void;
}) {
  return (
    <TouchableOpacity accessibilityRole={multiple ? 'checkbox' : 'radio'} accessibilityLabel={label}
      accessibilityState={{ checked }} onPress={onPress} style={[styles.choice, checked && styles.selected]}>
      <Text style={[styles.choiceLabel, checked && styles.selectedLabel]}>{checked ? '✓  ' : ''}{label}</Text>
    </TouchableOpacity>
  );
}

function errorMessage(error: Error) {
  if (isAxiosError(error)) {
    if (error.response?.status === 409) return 'That username or email is already in use.';
    if (error.response?.status === 403) return 'Only administrators can create users.';
    const detail = error.response?.data?.detail ?? error.response?.data?.message;
    if (typeof detail === 'string') return detail;
    if (!error.response) return 'Could not confirm account creation. Check your connection and the user list before retrying.';
  }
  return 'Could not create the user. Check the details and try again.';
}

export default function AddUserScreen() {
  const navigation = useNavigation();
  const [identity, setIdentity] = useState({ firstName: '', lastName: '', username: '', email: '' });
  const [role, setRole] = useState<UserRole>('OPERATOR');
  const [selection, setSelection] = useState<string[]>([]);
  const driver = role === 'DRIVER';
  const scoped = driver || role === 'OPERATOR';
  const catalogue = useQuery({ queryKey: ['units'], queryFn: unitsApi.list, enabled: scoped });
  const eligible = (catalogue.data ?? []).filter(unit =>
    ['vehicle', 'truck'].includes(unit.unitType?.toLowerCase()) === driver);
  const assignedUnits = scoped ? selection.filter(code => eligible.some(unit => unit.unitCode === code)) : [];
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity.email.trim());
  const canSubmit = fieldKeys.every(key => identity[key].trim()) && validEmail &&
    (!scoped || (catalogue.isSuccess && (driver ? assignedUnits.length === 1 : assignedUnits.length > 0)));
  const submitting = useRef(false);
  const invite = useMutation({
    mutationFn: createUser,
    retry: false,
    onError: () => { submitting.current = false; },
  });

  function submit() {
    if (!canSubmit || submitting.current) return;
    submitting.current = true;
    invite.mutate({
      firstName: identity.firstName.trim(), lastName: identity.lastName.trim(),
      username: identity.username.trim(), email: identity.email.trim(), role, assignedUnits,
    });
  }

  function selectRole(option: UserRole) {
    if (role !== option) {
      setRole(option);
      setSelection([]);
    }
  }

  function selectUnit(code: string) {
    if (driver) setSelection([code]);
    else setSelection(current => current.includes(code) ? current.filter(item => item !== code) : [...current, code]);
  }

  if (invite.isSuccess) {
    return (
      <View style={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>User created</Text>
        <Text>{invite.variables.username} was created with the email address {invite.variables.email}.</Text>
        <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => navigation.goBack()}>
          <Text style={styles.buttonLabel}>Done</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.card} pointerEvents={invite.isPending ? 'none' : 'auto'}>
          {fieldKeys.map(key => (
            <View key={key}>
              <Text style={styles.label}>{fields[key]}</Text>
              <TextInput accessibilityLabel={fields[key]} style={styles.input} value={identity[key]}
                editable={!invite.isPending} onChangeText={text => setIdentity(current => ({ ...current, [key]: text }))}
                autoCapitalize={key === 'firstName' || key === 'lastName' ? 'words' : 'none'}
                keyboardType={key === 'email' ? 'email-address' : 'default'} autoCorrect={false} />
            </View>
          ))}
          <Text style={styles.label}>Role</Text>
          <View style={styles.options}>
            {roles.map(option => <Choice key={option} label={ROLE_LABEL[option]} checked={role === option}
              onPress={() => selectRole(option)} />)}
          </View>
          <Text style={styles.label}>{driver ? 'Assigned truck' : 'Assigned units'}</Text>
          {!scoped ? <Text>All units are assigned automatically.</Text>
            : catalogue.isPending ? <ActivityIndicator accessibilityLabel="Loading units" />
            : catalogue.isError ? (
              <TouchableOpacity accessibilityRole="button" onPress={() => catalogue.refetch()}>
                <Text style={styles.selectedLabel}>Could not load units. Tap to retry.</Text>
              </TouchableOpacity>
            ) : eligible.length === 0 ? <Text>No eligible units available.</Text> : (
              <View style={styles.options}>
                {eligible.map(unit => <Choice key={unit.unitCode} label={unit.unitCode + ' — ' + unit.name}
                  checked={assignedUnits.includes(unit.unitCode)} multiple={!driver}
                  onPress={() => selectUnit(unit.unitCode)} />)}
              </View>
            )}
        </View>
        {invite.isError && <Text accessibilityRole="alert" style={styles.error}>{errorMessage(invite.error)}</Text>}
        <TouchableOpacity accessibilityRole="button" disabled={!canSubmit || invite.isPending}
          style={[styles.button, (!canSubmit || invite.isPending) && styles.disabled]} onPress={submit}>
          <Text style={styles.buttonLabel}>{invite.isPending ? 'Creating user…' : 'Create & send invite'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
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
