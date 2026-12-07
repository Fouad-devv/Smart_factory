import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { pushApi } from './api';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function registerPushToken(): Promise<string | null> {
  if (!Device.isDevice) {
    console.warn('[Notifications] Push tokens only work on physical devices.');
    return null;
  }

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;

  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    console.warn('[Notifications] Permission denied — push notifications disabled.');
    return null;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('alerts', {
      name: 'Cold Chain Alerts',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FF231F7C',
    });
  }

  const token = (await Notifications.getExpoPushTokenAsync()).data;

  try {
    await pushApi.registerToken(token);
  } catch (err) {
    console.warn('[Notifications] Failed to register token with server:', err);
  }

  return token;
}

export function useNotificationListeners(
  onAlert: (alertId: string, title: string, body: string) => void,
): () => void {
  const receivedSub = Notifications.addNotificationReceivedListener((notification) => {
    const { alertId, title, body } = notification.request.content.data as {
      alertId?: string;
      title?: string;
      body?: string;
    };
    if (alertId) {
      onAlert(alertId, title ?? 'Alert', body ?? '');
    }
  });

  const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
    const { alertId } = response.notification.request.content.data as { alertId?: string };
    if (alertId) {
      onAlert(alertId, '', '');
    }
  });

  return () => {
    receivedSub.remove();
    responseSub.remove();
  };
}
