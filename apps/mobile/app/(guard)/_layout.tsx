import { Tabs } from 'expo-router';
import { Icon } from '../../src/Icon';
import { body, useTheme } from '../../src/theme';

/** Perfil Guardia: portería (lectura de QR, bitácora y paquetería). Íconos `svgI` del prototipo de la app. */
export default function GuardTabs() {
  const t = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.green,
        tabBarInactiveTintColor: t.mute,
        tabBarLabelStyle: body(11, 600),
        tabBarStyle: { backgroundColor: t.card, borderTopColor: t.line, height: 64, paddingBottom: 8 },
      }}
    >
      <Tabs.Screen name="scan" options={{ title: 'Escanear', tabBarIcon: ({ color }) => <Icon name="qr" color={color} /> }} />
      <Tabs.Screen name="visits" options={{ title: 'Bitácora', tabBarIcon: ({ color }) => <Icon name="agenda" color={color} /> }} />
      <Tabs.Screen name="parcels" options={{ title: 'Paquetes', tabBarIcon: ({ color }) => <Icon name="box" color={color} /> }} />
    </Tabs>
  );
}
