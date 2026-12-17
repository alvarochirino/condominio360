import { Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LABELS, type NotificationCategory, type NotificationPrefs } from '@condominio360/shared';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { fmt } from '../../src/format';
import { H3, Hdr, Mute, Page, Sum, Toggle } from '../../src/kit';
import { body, heading, useTheme } from '../../src/theme';
import { Button, Chip } from '../../src/ui';

const PREFS: [NotificationCategory, string][] = [
  ['pagos', 'Pagos y vencimientos'],
  ['paquetes', 'Paquetes y delivery'],
  ['agenda', 'Actividades y asambleas'],
  ['ev', 'Carga de auto y moto'],
  ['verde', 'Riego de mi árbol adoptado'],
  ['seguridad', 'Alertas de seguridad'],
];

/** Mi perfil (prototipo `P.perfil`) con «Avisos que querés recibir». */
export default function Perfil() {
  const t = useTheme();
  const qc = useQueryClient();
  const { me, membership, unitId, hasModule, logout, selectMembership } = useAuth();
  const units = useQuery({ queryKey: ['units', 'mine'], queryFn: api.units.mine, enabled: !!unitId });
  const veh = useQuery({ queryKey: ['vehicles'], queryFn: api.smartcharge.vehicles, enabled: hasModule('SMART_CHARGE') && !!unitId });
  const chargers = useQuery({ queryKey: ['chargers'], queryFn: api.smartcharge.chargers, enabled: hasModule('SMART_CHARGE') && !!unitId });
  const prefs = useQuery({ queryKey: ['prefs'], queryFn: api.notifications.prefs });
  const kids = useQuery({ queryKey: ['kids', 'profiles'], queryFn: api.kids.profiles, enabled: hasModule('COMMUNITY') });
  const set = useMutation({
    mutationFn: (p: Partial<NotificationPrefs>) => api.notifications.setPrefs(p),
    onMutate: (p) => qc.setQueryData<NotificationPrefs>(['prefs'], (old) => (old ? { ...old, ...p } : old)),
    onSuccess: (p) => qc.setQueryData(['prefs'], p),
  });
  const u = units.data?.find((x) => x.id === unitId);
  const auto = veh.data?.find((v) => v.kind === 'AUTO');
  const moto = veh.data?.find((v) => v.kind === 'MOTO');
  const priv = chargers.data?.find((c) => c.ownerUnitId && c.ownerUnitId === unitId);
  const rows = [
    ...(u ? [{ dt: 'Coeficiente', dd: `${fmt(u.coefficient * 100, 3)} %` }] : []),
    ...(auto ? [{ dt: 'Auto', dd: `${auto.name} · ${auto.plate}` }] : []),
    ...(moto ? [{ dt: 'Moto', dd: moto.plate }] : []),
    ...(priv ? [{ dt: 'Cargador privado', dd: `${priv.name} · ${fmt(priv.maxPowerKw, 0)} kW` }] : []),
    ...(kids.data?.length ? [{ dt: 'Velatacuses registrados', dd: kids.data.map((k) => `${k.name} (${k.age})`).join(', ') }] : []),
  ];
  return (
    <Page>
      <Hdr title="Mi perfil" />
      <View style={{ marginHorizontal: 16 }}>
        <View style={{ backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 22, padding: 16 }}>
          <Text style={[heading(17, 700), { color: t.ink }]}>{me?.fullName}</Text>
          <Mute style={{ marginTop: 4, marginBottom: 10 }}>{`${membership ? LABELS.role[membership.role] : ''}${membership?.units[0] ? ` · Casa ${membership.units[0].code}` : ''} · ${membership?.condominiumName ?? ''}`}</Mute>
          {rows.length > 0 && <Sum rows={rows} />}
        </View>

        <H3 style={{ marginTop: 18, marginBottom: 8 }}>Avisos que querés recibir</H3>
        <View style={{ backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 22, padding: 16, gap: 12 }}>
          {PREFS.map(([k, l]) => (
            <View key={k} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <Text style={[body(15), { color: t.ink, flex: 1 }]}>{l}</Text>
              <Toggle on={prefs.data?.[k] ?? true} label={l} onPress={() => set.mutate({ [k]: !(prefs.data?.[k] ?? true) })} />
            </View>
          ))}
        </View>

        {me && me.memberships.length > 1 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 16 }}>
            {me.memberships.map((m) => (
              <Chip key={m.condominiumId} label={m.condominiumName} active={m.condominiumId === membership?.condominiumId} onPress={() => selectMembership(m.condominiumId)} />
            ))}
          </View>
        )}
        <View style={{ marginTop: 16 }}>
          <Button block variant="soft" title="Cerrar sesión" onPress={() => void logout()} />
        </View>
      </View>
      <View style={{ height: 24 }} />
    </Page>
  );
}
