import React, { useEffect } from 'react';
import { registerRootComponent } from 'expo';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './src/auth/AuthContext';
import AppNavigator from './src/navigation/AppNavigator';
import { registerPushToken, useNotificationListeners } from './src/services/notifications';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 2,
    },
  },
});

function NotificationBootstrap() {
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isAuthenticated) return;
    registerPushToken().catch(err =>
      console.warn('[App] Push token registration failed:', err)
    );
  }, [isAuthenticated]);

  useEffect(() => {
    const cleanup = useNotificationListeners((_alertId, title, body) => {
      // TanStack Query will refresh alert list on next focus;
      // the notification banner already shows the message.
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
    });
    return cleanup;
  }, []);

  return null;
}

function App() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <NotificationBootstrap />
          <AppNavigator />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

registerRootComponent(App);
