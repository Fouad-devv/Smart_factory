import React from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Image,
} from 'react-native';
import { useAuth } from '../auth/AuthContext';

export default function LoginScreen() {
  const { login, isLoggingIn } = useAuth();

  return (
    <View style={styles.container}>
      <View style={styles.logoBox}>
        <Text style={styles.logo}>❄️</Text>
        <Text style={styles.title}>Cold Chain{'\n'}Monitoring</Text>
        <Text style={styles.subtitle}>Smart Factory — ENSA Béni Mellal</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.welcome}>Welcome</Text>
        <Text style={styles.desc}>
          Sign in with your organizational account to access real-time cold unit supervision.
        </Text>

        {isLoggingIn ? (
          <ActivityIndicator size="large" color="#1A56DB" style={{ marginTop: 32 }} />
        ) : (
          <TouchableOpacity style={styles.btn} onPress={login} activeOpacity={0.85}>
            <Text style={styles.btnText}>Sign in with Keycloak</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1A56DB',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  logoBox: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logo: {
    fontSize: 72,
    marginBottom: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
    lineHeight: 36,
  },
  subtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 8,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 32,
    width: '100%',
    maxWidth: 380,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
  },
  welcome: {
    fontSize: 22,
    fontWeight: '700',
    color: '#111928',
    marginBottom: 12,
  },
  desc: {
    fontSize: 14,
    color: '#6B7280',
    lineHeight: 22,
  },
  btn: {
    backgroundColor: '#1A56DB',
    borderRadius: 12,
    paddingVertical: 16,
    marginTop: 32,
    alignItems: 'center',
  },
  btnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
