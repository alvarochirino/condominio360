import { Text, View } from 'react-native';
import { SIMULATED_CALL_KINDS, type EmergencyContact } from '@condominio360/shared';
import { useRouter, type Href } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { CallGateSheet, CallSheet, dial } from '../../src/community';
import type { IconName } from '../../src/Icon';
import { Big, Ico, Item, Mute, Page } from '../../src/kit';
import { useSheet } from '../../src/pay';
import { body, useTheme } from '../../src/theme';
import { Button } from '../../src/ui';

/** Más (prototipo `P.mas`): accesos a las pantallas apiladas y «Portería 24 horas». */
export default function More() {
  const t = useTheme();
  const router = useRouter();
  const { me, membership, hasModule, unitId } = useAuth();
  const { sheet } = useSheet();
  const condo = useQuery({ queryKey: ['condo'], queryFn: api.condominiums.current });
  const parcels = useQuery({ queryKey: ['parcels', 'mine'], queryFn: () => api.parcels.list({ mine: true }), enabled: hasModule('ACCESS') });
  const notes = useQuery({ queryKey: ['notifications'], queryFn: api.notifications.list });
  const cams = useQuery({ queryKey: ['cameras'], queryFn: api.security.cameras, enabled: hasModule('ACCESS') });
  const contacts = useQuery({ queryKey: ['contacts'], queryFn: () => api.condominiums.contacts() });
  // Administración por intercomunicador (tono simulado); emergencias marcan directo, sin esperar.
  const call = (c: EmergencyContact) =>
    SIMULATED_CALL_KINDS.includes(c.kind) ? sheet(<CallSheet kind={c.kind} label={c.label.toLowerCase()} phone={c.phone} />) : void dial(c.phone);
  const SUB: Record<EmergencyContact['kind'], string> = {
    ADMINISTRACION: 'te atienden en horario de oficina',
    BOMBEROS: 'emergencias · marca directo',
    POLICIA: 'emergencias · marca directo',
    AMBULANCIA: 'emergencias · marca directo',
    OTRO: 'marca directo',
  };
  const pend = (parcels.data ?? []).filter((p) => p.status === 'RECEIVED').length;
  const unread = (notes.data ?? []).filter((n) => !n.readAt).length;

  const items: [Href, IconName, string, string, boolean][] = [
    ['/(resident)/agenda', 'agenda', 'Agenda del condominio', 'Actividades, avisos y asambleas', true],
    ['/(resident)/verde', 'leaf', 'Verde Toborochi', 'Carbono capturado y adopción de árboles', hasModule('COMMUNITY')],
    ['/(resident)/velatacuses', 'kid', 'Rincón de los velatacuses', 'Videos, juegos y normas pa’ velatacuses', hasModule('COMMUNITY')],
    ['/(resident)/services', 'serv', 'Servicios pa’ tu casa', 'Lavandería, limpieza, jardinería y más', hasModule('COMMUNITY')],
    ['/(resident)/mascotas', 'paw', 'Mascotas', 'Carnet de vacunas, paseos, baño y hospedaje', hasModule('PETS')],
    ['/(resident)/parcels', 'box', 'Paquetes y delivery', pend ? `${pend} en portería` : 'Sin pendientes', hasModule('ACCESS')],
    ['/(resident)/visits', 'visit', 'Visitas', 'Códigos QR temporales', hasModule('ACCESS')],
    ['/(resident)/cameras', 'cam', 'Cámaras', `${cams.data?.length ?? 5} cámaras de áreas comunes`, hasModule('ACCESS')],
    ['/(resident)/notifications', 'bell', 'Notificaciones', unread ? `${unread} sin leer` : 'Al día', true],
    ['/(resident)/perfil', 'user', 'Mi perfil', 'Unidad, vehículos y avisos', true],
  ];

  return (
    <Page>
      <Big title="Más" sub={`${me?.fullName ?? ''}${membership?.units[0] ? ` · Casa ${membership.units[0].code}` : ''}`} />
      <View style={{ gap: 10, marginHorizontal: 16 }}>
        {items
          .filter((x) => x[4])
          .map(([href, icon, title, sub]) => (
            <Item key={String(href)} lead={<Ico icon={icon} color={t.ink} />} title={title} sub={sub} end={<Text style={[body(15), { color: t.mute }]}>›</Text>} onPress={() => router.push(href)} />
          ))}
      </View>
      <View style={{ margin: 16, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 22, padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={[body(15, 700), { color: t.ink }]}>Portería 24 horas</Text>
          <Mute>{`${condo.data?.settings.gateLabel ?? 'Interno 100'} · te atienden ahorita`}</Mute>
        </View>
        <Button small title="Llamar" onPress={() => sheet(<CallGateSheet phone={condo.data?.settings.gatePhone} />)} />
      </View>
      {(contacts.data ?? []).map((c) => (
        <View key={c.id} style={{ marginHorizontal: 16, marginBottom: 10, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 22, padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={[body(15, 700), { color: t.ink }]}>{c.label}</Text>
            <Mute>{`${c.phone} · ${SUB[c.kind]}`}</Mute>
          </View>
          <Button small variant={c.kind === 'ADMINISTRACION' || c.kind === 'OTRO' ? 'pri' : 'danger'} icon="phone" title="Llamar" onPress={() => call(c)} />
        </View>
      ))}
      {!unitId && <Mute center>Tu usuario no tiene una unidad asignada.</Mute>}
    </Page>
  );
}
