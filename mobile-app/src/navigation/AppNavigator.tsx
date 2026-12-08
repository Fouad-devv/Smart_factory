import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthContext';
import AddUnitScreen from '../screens/AddUnitScreen';
import AddUserScreen from '../screens/AddUserScreen';
import LoginScreen           from '../screens/LoginScreen';
import DashboardScreen       from '../screens/DashboardScreen';
import UnitsScreen           from '../screens/UnitsScreen';
import AlertsScreen          from '../screens/AlertsScreen';
import ProfileScreen         from '../screens/ProfileScreen';
import UnitDetailScreen      from '../screens/UnitDetailScreen';
import ScanLotScreen from '../screens/ScanLotScreen';
import QualityDecisionScreen from '../screens/QualityDecisionScreen';

const Tab   = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const BRAND = '#1A56DB';

const HEADER = {
  headerStyle:      { backgroundColor: BRAND },
  headerTintColor:  '#fff',
  headerTitleStyle: { fontWeight: '700' as const },
};

const TAB_ICONS: Record<string, { active: string; inactive: string }> = {
  Dashboard: { active: 'grid',           inactive: 'grid-outline' },
  Units:     { active: 'thermometer',    inactive: 'thermometer-outline' },
  Alerts:    { active: 'notifications',  inactive: 'notifications-outline' },
  ScanLot:   { active: 'qr-code', inactive: 'qr-code-outline' },
  Profile:   { active: 'person',         inactive: 'person-outline' },
};

function MainTabs() {
  const { user } = useAuth();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        ...HEADER,
        tabBarActiveTintColor:   BRAND,
        tabBarInactiveTintColor: '#9CA3AF',
        tabBarStyle: {
          backgroundColor: '#fff',
          borderTopColor: '#E5E7EB',
          borderTopWidth: 1,
          height: 60,
          paddingBottom: 8,
          paddingTop: 6,
          elevation: 8,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarIcon: ({ focused, color }) => {
          const cfg = TAB_ICONS[route.name] ?? { active: 'ellipse', inactive: 'ellipse-outline' };
          return <Ionicons name={(focused ? cfg.active : cfg.inactive) as any} size={22} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ title: 'Dashboard' }} />
      <Tab.Screen name="Units"     component={UnitsScreen}     options={{ title: 'Cold Units' }} />
      <Tab.Screen name="Alerts"    component={AlertsScreen}    options={{ title: 'Alerts' }} />
      {user?.roles.some(role => ['QUALITY_MANAGER', 'OPERATOR'].includes(role)) && (
        <Tab.Screen name="ScanLot" component={ScanLotScreen} options={{ title: 'Scan lot' }} />
      )}
      <Tab.Screen name="Profile"   component={ProfileScreen}   options={{ title: 'Profile' }} />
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
  const { user } = useAuth();
  return (
    <Stack.Navigator>
      <Stack.Screen name="Main"            component={MainTabs}            options={{ headerShown: false }} />
      <Stack.Screen name="UnitDetail"      component={UnitDetailScreen}    options={{ title: 'Unit Detail',     ...HEADER }} />
      {user?.roles.includes('ADMIN') && (
        <Stack.Group>
          <Stack.Screen name="AddUser" component={AddUserScreen} options={{ title: 'Add user', ...HEADER }} />
          <Stack.Screen name="AddUnit" component={AddUnitScreen} options={{ title: 'Add unit', ...HEADER }} />
        </Stack.Group>
      )}
      {user?.roles.includes('QUALITY_MANAGER') && (
        <Stack.Screen name="QualityDecision" component={QualityDecisionScreen} options={{ title: 'Quality Decision', ...HEADER }} />
      )}
    </Stack.Navigator>
  );
}

export default function AppNavigator() {
  const { isAuthenticated, isLoading, isLoggingIn } = useAuth();

  if (isLoading || isLoggingIn) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: BRAND }}>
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
