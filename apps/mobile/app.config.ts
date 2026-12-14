import type { ExpoConfig } from 'expo/config';

/**
 * Configuración de la app. Variables:
 *  EXPO_PUBLIC_API_URL  URL de la API (ej. https://api.midominio.bo/api/v1)
 *  EAS_PROJECT_ID       Id del proyecto en Expo/EAS (para push y builds)
 */
const config: ExpoConfig = {
  name: 'CONDOMINIO 360',
  slug: 'condominio360',
  scheme: 'condominio360',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  newArchEnabled: true,
  splash: {
    image: './assets/splash.png',
    resizeMode: 'contain',
    backgroundColor: '#1f4d3a',
  },
  ios: {
    bundleIdentifier: 'bo.arqplan.condominio360',
    supportsTablet: true,
    infoPlist: {
      NSCameraUsageDescription: 'La cámara se usa para leer los códigos QR de visitas en portería.',
      NSPhotoLibraryUsageDescription: 'Se usa para adjuntar comprobantes de pago y fotos de mantenimiento.',
    },
  },
  android: {
    package: 'bo.arqplan.condominio360',
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#1f4d3a' },
    permissions: ['CAMERA', 'POST_NOTIFICATIONS'],
  },
  web: { bundler: 'metro', favicon: './assets/icon.png' },
  plugins: [
    'expo-router',
    'expo-secure-store',
    ['expo-camera', { cameraPermission: 'La cámara se usa para leer los códigos QR de visitas en portería.' }],
    ['expo-image-picker', { photosPermission: 'Se usa para adjuntar comprobantes de pago.' }],
    ['expo-notifications', { color: '#1f4d3a' }],
  ],
  experiments: { typedRoutes: false },
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1',
    eas: process.env.EAS_PROJECT_ID ? { projectId: process.env.EAS_PROJECT_ID } : undefined,
  },
};

export default config;
