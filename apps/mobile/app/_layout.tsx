import { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { useFonts } from 'expo-font';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import {
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { AuthProvider, useAuth } from '../src/auth';
import { usePushNotifications } from '../src/notify';
import { useRealtime } from '../src/realtime';
import { useTheme } from '../src/theme';
import { Loading, ToastProvider, useToast } from '../src/ui';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1 } } });

// Al volver a la app (de segundo plano) se refrescan los datos vencidos: lo que el administrador cambia en el
// panel web (fotos del carrusel o de las áreas, publicaciones…) aparece sin cerrar la app.
if (Platform.OS !== 'web') {
  focusManager.setEventListener((setFocused) => {
    const sub = AppState.addEventListener('change', (s) => setFocused(s === 'active'));
    return () => sub.remove();
  });
}

/** Redirige según la sesión y el perfil: (auth) → (resident) | (guard). */
function Gate() {
  const { ready, me, profile } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const t = useTheme();
  const toast = useToast();
  // El mismo aviso puede llegar por tiempo real y por push con la app abierta: se muestra una sola vez.
  const recent = useRef(new Map<string, number>());
  const note = useCallback<typeof toast>(
    (msg, icon) => {
      const now = Date.now();
      if (now - (recent.current.get(msg) ?? 0) < 8000) return;
      recent.current.set(msg, now);
      toast(msg, icon);
    },
    [toast],
  );
  useRealtime(!!me, note);

  useEffect(() => {
    if (!ready) return;
    const group = segments[0];
    if (!me) {
      if (group !== '(auth)') router.replace('/(auth)/login');
    } else if (profile === 'guard' && group !== '(guard)') {
      router.replace('/(guard)/scan');
    } else if (profile === 'resident' && group !== '(resident)') {
      router.replace('/(resident)');
    }
  }, [ready, me, profile, segments, router]);

  // Después de la redirección: abrir la pantalla del aviso tocado.
  usePushNotifications(note);

  if (!ready) return <Loading />;
  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }} />
    </>
  );
}

export default function RootLayout() {
  // Tipografías del prototipo: Plus Jakarta Sans 500–800 (títulos) e Inter 400–700 (texto).
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  if (!fontsLoaded && !fontError) return null;
  return (
    <SafeAreaProvider>
      {/* Sigue la posición real del teclado (también dentro de las hojas `Modal`) para que no tape el campo activo. */}
      <KeyboardProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ToastProvider>
            <Gate />
          </ToastProvider>
        </AuthProvider>
      </QueryClientProvider>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}
