const ip = process.env.HOST_IP || '10.155.167.54';

export default {
  expo: {
    name: 'Cold Chain',
    slug: 'coldchain-mobile',
    version: '1.0.0',
    orientation: 'portrait',
    userInterfaceStyle: 'light',
    ios: {
      supportsTablet: false,
      bundleIdentifier: 'ma.ensa.coldchain',
    },
    android: {
      package: 'ma.ensa.coldchain',
      permissions: ['CAMERA', 'RECEIVE_BOOT_COMPLETED', 'VIBRATE'],
    },
    plugins: [
      'expo-notifications',
      ['expo-camera', { cameraPermission: 'Allow Cold Chain to scan lot QR codes.' }],
    ],
    scheme: 'coldchain',
    extra: {
      ...(process.env.EAS_PROJECT_ID ? { eas: { projectId: process.env.EAS_PROJECT_ID } } : {}),
      keycloakUrl:    `http://${ip}:8180`,
      keycloakRealm:  'coldchain',
      keycloakClientId: 'mobile-app',
      apiBaseUrl:     `http://${ip}:8088`,
      wsUrl:          `ws://${ip}:8088/ws/websocket`,
    },
  },
};
