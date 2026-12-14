import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { LABELS } from '@condominio360/shared';
import { useAuth } from '../../src/auth';
import { useTheme } from '../../src/theme';
import { Button, Card, Chip, H2, P, Row, Screen } from '../../src/ui';

const LINKS = [
  ['🚗', 'Visitas con QR', 'Generá pases para tus invitados', '/(resident)/visits'],
  ['📦', 'Paquetes y delivery', 'Lo que llegó a portería', '/(resident)/parcels'],
  ['🛠️', 'Mantenimiento', 'Reportá un problema', '/(resident)/maintenance'],
  ['🔔', 'Notificaciones', 'Avisos del condominio', '/(resident)/notifications'],
] as const;

export default function More() {
  const t = useTheme();
  const router = useRouter();
  const { me, membership, logout, selectMembership } = useAuth();
  return (
    <Screen title="Más">
      {LINKS.map(([icon, title, desc, href]) => (
        <Pressable key={href} onPress={() => router.push(href)}>
          <Card>
            <Row gap={14}>
              <Text style={{ fontSize: 28 }}>{icon}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{title}</Text>
                <P muted>{desc}</P>
              </View>
            </Row>
          </Card>
        </Pressable>
      ))}
      <Card>
        <H2>Mi perfil</H2>
        <P bold>{me?.fullName}</P>
        <P muted>{me?.email}</P>
        <P muted>{membership ? `${LABELS.role[membership.role]} · ${membership.condominiumName}` : ''}</P>
        {me && me.memberships.length > 1 && (
          <Row gap={6} wrap>
            {me.memberships.map((m) => (
              <Chip key={m.condominiumId} label={m.condominiumName} active={m.condominiumId === membership?.condominiumId} onPress={() => selectMembership(m.condominiumId)} />
            ))}
          </Row>
        )}
        <Button variant="secondary" title="Cerrar sesión" onPress={() => void logout()} />
      </Card>
    </Screen>
  );
}
