import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/auth';
import { useRealtime } from '../src/realtime';
import { useTheme } from '../src/theme';
import { Loading } from '../src/ui';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1 } } });

/** Redirige según la sesión y el perfil: (auth) → (resident) | (guard). */
function Gate() {
  const { ready, me, profile } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const t = useTheme();
  useRealtime(!!me);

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

  if (!ready) return <Loading />;
  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }} />
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Gate />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
