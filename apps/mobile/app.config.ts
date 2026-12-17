import type { ExpoConfig } from 'expo/config';

/**
 * Configuración de la app.
 *  EXPO_PUBLIC_API_URL  URL de la API. En los APK la fija el perfil de eas.json; si falta, se usa la demo.
 * El projectId de EAS va fijo: el token push lo necesita dentro del APK y el .env no viaja al build.
 * Guía: docs/PASO-A-PASO-APK-FIREBASE.md.
 */
const EAS_PROJECT_ID = '2666998b-ffab-4dd6-aa38-970ede51859e'; // proyecto @alvarochirino/condominio360 en expo.dev
const DEMO_API_URL = 'https://api-demo-bd43fa0b.up.railway.app'; // API de la demo en Railway, sin /api/v1

const config: ExpoConfig = {
  name: 'CONDOMINIO 360',
  slug: 'condominio360',
  owner: 'alvarochirino',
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
    versionCode: 1,
    // Identifica la app ante Firebase (FCM). No es secreto: se versiona (ver docs/PASO-A-PASO-APK-FIREBASE.md, etapa 3).
    googleServicesFile: './google-services.json',
  },
  web: { bundler: 'metro', favicon: './assets/icon.png' },
  plugins: [
    'expo-router',
    'expo-secure-store',
    ['expo-camera', { cameraPermission: 'La cámara se usa para leer los códigos QR de visitas en portería y sacar foto de los paquetes.' }],
    ['expo-image-picker', { photosPermission: 'Se usa para adjuntar comprobantes de pago y fotos.', cameraPermission: 'La cámara se usa para sacar foto de los paquetes que llegan a portería.' }],
    // Ícono de la barra de estado: silueta blanca (scripts/gen-notification-icon.mjs); color = verde del prototipo.
    ['expo-notifications', { icon: './assets/notification-icon.png', color: '#18764a' }],
    // Videos propios del canal de los velatacuses (fase 13): sin reproducción en segundo plano ni PiP.
    ['expo-video', { supportsBackgroundPlayback: false, supportsPictureInPicture: false }],
  ],
  experiments: { typedRoutes: false },
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? `${DEMO_API_URL}/api/v1`,
    eas: EAS_PROJECT_ID ? { projectId: EAS_PROJECT_ID } : undefined,
  },
};

export default config;
