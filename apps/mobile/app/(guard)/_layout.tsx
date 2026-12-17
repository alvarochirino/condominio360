import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../src/Icon';
import { body, useTheme } from '../../src/theme';

/** Perfil Guardia: portería (lectura de QR, bitácora y paquetería). Íconos `svgI` del prototipo de la app. */
export default function GuardTabs() {
  const t = useTheme();
  // De borde a borde (Android 15+): la barra crece lo que ocupa la barra de navegación del sistema.
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: t.green,
        tabBarInactiveTintColor: t.mute,
        tabBarLabelStyle: body(11, 600),
        tabBarStyle: { backgroundColor: t.card, borderTopColor: t.line, height: 64 + insets.bottom, paddingBottom: 8 + insets.bottom },
      }}
    >
      <Tabs.Screen name="scan" options={{ title: 'Escanear', tabBarIcon: ({ color }) => <Icon name="qr" color={color} /> }} />
      <Tabs.Screen name="visits" options={{ title: 'Bitácora', tabBarIcon: ({ color }) => <Icon name="agenda" color={color} /> }} />
      <Tabs.Screen name="parcels" options={{ title: 'Paquetes', tabBarIcon: ({ color }) => <Icon name="box" color={color} /> }} />
    </Tabs>
  );
}
