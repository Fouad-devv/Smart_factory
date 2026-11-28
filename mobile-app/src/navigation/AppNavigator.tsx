import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Text } from 'react-native';
import { useAuth } from '../auth/AuthContext';
import LoginScreen          from '../screens/LoginScreen';
import DashboardScreen      from '../screens/DashboardScreen';
import AlertsScreen         from '../screens/AlertsScreen';
import ProfileScreen        from '../screens/ProfileScreen';
import UnitDetailScreen     from '../screens/UnitDetailScreen';
import ScanLotScreen        from '../screens/ScanLotScreen';
import QualityDecisionScreen from '../screens/QualityDecisionScreen';

const Tab   = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const HEADER = {
  headerStyle:      { backgroundColor: '#1A56DB' },
  headerTintColor:  '#fff',
  headerTitleStyle: { fontWeight: '700' as const },
};

function MainTabs() {
  return (
    <Tab.Navigator screenOptions={{ ...HEADER, tabBarActiveTintColor: '#1A56DB' }}>
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          title: 'Cold Units',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>🌡️</Text>,
        }}
      />
      <Tab.Screen
        name="Alerts"
        component={AlertsScreen}
        options={{
          title: 'Alerts',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>🔔</Text>,
        }}
      />
      <Tab.Screen
        name="Scan"
        component={ScanLotScreen}
        options={{
          title: 'Scan Lot',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>📷</Text>,
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          title: 'Profile',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>👤</Text>,
        }}
      />
    </Tab.Navigator>
  );
}

function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login" component={LoginScreen} />
    </Stack.Navigator>
  );
}

function AppStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
      <Stack.Screen
        name="UnitDetail"
        component={UnitDetailScreen}
        options={{ title: 'Unit Detail', ...HEADER }}
      />
      <Stack.Screen
        name="QualityDecision"
        component={QualityDecisionScreen}
        options={{ title: 'Quality Decision', ...HEADER }}
      />
    </Stack.Navigator>
  );
}

export default function AppNavigator() {
  const { isAuthenticated, isLoading } = useAuth();

  // Show spinner only during the initial session-restore check,
  // NOT during the login flow (LoginScreen handles that itself).
  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#1A56DB' }}>
        <ActivityIndicator size="large" color="#fff" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      {isAuthenticated ? <AppStack /> : <AuthStack />}
    </NavigationContainer>
  );
}
