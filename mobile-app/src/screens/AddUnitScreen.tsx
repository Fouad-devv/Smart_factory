import React, { useRef, useState } from 'react';
import { ActivityIndicator, Button, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { Choice, styles } from '../components/AdminForm';
import { adminUnitsApi } from '../services/api';

const types = { refrigerator: 'Refrigerator', freezer: 'Freezer', controlled_room: 'Cold room', vehicle: 'Truck' };

export default function AddUnitScreen() {
  const navigation = useNavigation();
  const client = useQueryClient();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [type, setType] = useState('refrigerator');
  const [site, setSite] = useState<number>();
  const [temp, setTemp] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const submitting = useRef(false);
  const sites = useQuery({ queryKey: ['unit-sites'], queryFn: adminUnitsApi.sites });
  const users = useQuery({ queryKey: ['admin-users'], queryFn: adminUnitsApi.users });
  const truck = type === 'vehicle';
  const eligible = users.data?.filter(user => user.enabled && user.role === (truck ? 'DRIVER' : 'OPERATOR')) ?? [];
  const target = Number(temp.trim().replace(',', '.'));
  const validCode = /^[A-Za-z0-9][A-Za-z0-9._-]{0,49}$/.test(code.trim());
  const valid = name.trim() && validCode && temp.trim() && Number.isFinite(target) &&
    sites.data?.some(s => s.id === site) && (!selected.length || users.isSuccess);
  const save = useMutation({
    mutationFn: adminUnitsApi.create,
    retry: false,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['units'] });
      void client.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: () => { submitting.current = false; },
  });

  function submit() {
    if (!valid || site === undefined || submitting.current) return;
    submitting.current = true;
    save.mutate({ name: name.trim(), unitCode: code.trim(), unitType: type, siteId: site, targetTemp: target,
      assigneeIds: eligible.filter(u => selected.includes(u.id)).map(u => u.id) });
  }

  if (save.isSuccess) {
    return <View style={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>Unit created</Text>
      <Text>{save.data.unitCode} is offline. Open the unit to activate its sensor.</Text>
      {!save.data.assignmentsSynced && <Text>User assignments are syncing.</Text>}
      <Button title="Done" onPress={() => navigation.goBack()} />
    </View>;
  }

  const status = isAxiosError(save.error) ? save.error.response?.status : undefined;
  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.card} pointerEvents={save.isPending ? 'none' : 'auto'}>
          <Text style={styles.label}>Unit name</Text>
          <TextInput accessibilityLabel="Unit name" style={styles.input} maxLength={255} value={name} onChangeText={setName} editable={!save.isPending} />
          <Text style={styles.label}>Unit code</Text>
          <TextInput accessibilityLabel="Unit code" style={styles.input} maxLength={50} value={code} onChangeText={setCode} autoCorrect={false} autoCapitalize="none" editable={!save.isPending} />
          {!!code && !validCode && <Text style={styles.error}>Start with a letter or number. Use letters, numbers, dots, underscores or hyphens.</Text>}
          <Text style={styles.label}>Unit type</Text>
          <View style={styles.options}>{Object.entries(types).map(([key,label]) =>
            <Choice key={key} label={label} checked={type === key} onPress={() => {
              if ((key === 'vehicle') !== truck) setSelected([]);
              setType(key);
            }} />)}</View>
          <Text style={styles.label}>Site</Text>
          {sites.isPending ? <ActivityIndicator accessibilityLabel="Loading sites" /> : sites.isError ?
            <Button title="Retry loading sites" onPress={() => sites.refetch()} /> : sites.data.length === 0 ?
            <Text>No sites available.</Text> : <View style={styles.options}>{sites.data.map(s =>
              <Choice key={s.id} label={s.name} checked={s.id === site} onPress={() => setSite(s.id)} />)}</View>}
          <Text style={styles.label}>Target temperature (°C)</Text>
          <TextInput accessibilityLabel="Target temperature (°C)" style={styles.input} value={temp} onChangeText={setTemp}
            keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'} editable={!save.isPending} />
          <Text style={styles.label}>{truck ? 'Drivers' : 'Operators'} (optional)</Text>
          {truck && <Text>Selecting a driver replaces their current truck.</Text>}
          {users.isPending ? <ActivityIndicator accessibilityLabel="Loading accounts" /> : users.isError ?
            <Button title="Retry loading users" onPress={() => users.refetch()} /> : eligible.length === 0 ?
            <Text>No eligible users.</Text> : eligible.map(u =>
              <Choice key={u.id} multiple label={truck && u.assignedUnits.length ? u.username + ' (currently ' + u.assignedUnits.join(', ') + ')' : u.username}
                checked={selected.includes(u.id)} onPress={() => setSelected(ids =>
                  ids.includes(u.id) ? ids.filter(id => id !== u.id) : [...ids,u.id])} />)}
          <Text>Admins, quality managers, and managers receive access automatically.</Text>
        </View>
        {save.isError && <Text accessibilityRole="alert" style={styles.error}>
          {status === 409 ? 'That unit code is already in use.' : status === 400 ? 'Check the unit details and selected users.' :
            'Could not confirm creation. Check the Units list before retrying.'}
        </Text>}
        <TouchableOpacity accessibilityRole="button" disabled={!valid || save.isPending} onPress={submit}
          style={[styles.button, (!valid || save.isPending) && styles.disabled]}>
          <Text style={styles.buttonLabel}>{save.isPending ? 'Creating…' : 'Create unit'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
