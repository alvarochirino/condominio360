/**
 * Mascotas (fase 14, extensión aprobada — ADR 0004): piezas compartidas de las pantallas del dueño.
 * Mismos tokens y componentes del condominio (Box, Item, Ico, hojas, Pill).
 */
import { Image, Pressable, Text, View } from 'react-native';
import { PET_SPECIES, VACCINE_STATUS_LABEL, type Pet, type PetBasic, type PetBookingStatus, type VaccineStatus, type VetContact } from '@condominio360/shared';
import { dial, SheetTitle } from './community';
import { Icon, type IconName } from './Icon';
import { Item, Mute, Pill } from './kit';
import { useSheet } from './pay';
import { body, heading, tint, useTheme } from './theme';
import { Button } from './ui';

export const speciesLabel = (s: string) => PET_SPECIES.find((x) => x.key === s)?.label ?? s;

/** Foto de la mascota o su inicial sobre el color de la especie. */
export function PetAvatar({ pet, size = 56 }: { pet: Pick<PetBasic, 'name' | 'photoUrl' | 'species'>; size?: number }) {
  const t = useTheme();
  const bg = { CANINO: '#b07a46', FELINO: '#6b7a8f', AVE: '#18764a', CONEJO: '#cf3d84', OTRO: '#5b3fa0' }[pet.species] ?? t.green;
  if (pet.photoUrl)
    return <Image source={{ uri: pet.photoUrl }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.line }} accessibilityLabel={`Foto de ${pet.name}`} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={[heading(size * 0.42), { color: '#fff' }]}>{pet.name.slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

export function VaccinePill({ s }: { s: VaccineStatus }) {
  const t = useTheme();
  const c = { al_dia: [tint(t.green, 15), t.green], por_vencer: [tint(t.sun, 22), t.waitInk], vencida: [tint(t.red, 15), t.red], sin_refuerzo: [t.soft, t.mute] }[s];
  return <Pill label={VACCINE_STATUS_LABEL[s]} bg={c[0]} color={c[1]} />;
}

export function BookingPill({ s }: { s: PetBookingStatus }) {
  const t = useTheme();
  const m: Record<PetBookingStatus, [string, string, string]> = {
    SOLICITADA: ['Solicitada', tint(t.sun, 22), t.waitInk],
    CONFIRMADA: ['Confirmada', tint(t.green, 15), t.green],
    EN_CURSO: ['En curso', tint(t.blue, 15), t.blue],
    FINALIZADA: ['Finalizada', t.soft, t.ink],
    CANCELADA: ['Cancelada', tint(t.red, 12), t.red],
  };
  return <Pill label={m[s][0]} bg={m[s][1]} color={m[s][2]} />;
}

/** Hoja de emergencia: veterinarias 24 h primero; «Llamar» abre el marcador directo. */
export function VetsSheet({ vets, emergency }: { vets: VetContact[]; emergency?: boolean }) {
  const t = useTheme();
  const { closeSheet } = useSheet();
  const list = [...vets].sort((a, b) => Number(b.is24h) - Number(a.is24h) || a.sortOrder - b.sortOrder);
  return (
    <View>
      <SheetTitle>{emergency ? 'Emergencia veterinaria' : 'Veterinarias de referencia'}</SheetTitle>
      <Mute>{emergency ? 'Llamá primero a una veterinaria 24 h. Mantené a tu mascota quieta y abrigada.' : 'Directorio que carga la administración del condominio.'}</Mute>
      <View style={{ gap: 10, marginTop: 12 }}>
        {list.map((v) => (
          <Item
            key={v.id}
            lead={<View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: v.is24h ? tint(t.red, 14) : t.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="phone" size={22} color={v.is24h ? t.red : t.green} /></View>}
            title={v.name}
            sub={[v.is24h ? 'Atiende 24 h' : null, v.address].filter(Boolean).join(' · ') || v.phone}
            end={<Button small variant={v.is24h ? 'danger' : 'pri'} icon="phone" title="Llamar" onPress={() => void dial(v.phone)} />}
          />
        ))}
        {!list.length && <Mute>La administración todavía no cargó veterinarias.</Mute>}
        <Button block variant="soft" title="Cerrar" onPress={closeSheet} />
      </View>
    </View>
  );
}

export function RulesSheet({ rules }: { rules: string[] }) {
  const t = useTheme();
  const { closeSheet } = useSheet();
  return (
    <View>
      <SheetTitle>Normas pa’ mascotas</SheetTitle>
      <View style={{ gap: 10, marginTop: 10 }}>
        {rules.map((r, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <Icon name="paw" size={20} color={t.green} />
            <Text style={[body(15), { color: t.ink, flex: 1 }]}>{r}</Text>
          </View>
        ))}
        {!rules.length && <Mute>El condominio todavía no publicó normas pa’ mascotas.</Mute>}
        <Button block variant="soft" title="Entendido" onPress={closeSheet} />
      </View>
    </View>
  );
}

/** Tarjeta de atajo (Vacunas, Paseo, Consejos…). */
export function Shortcut({ icon, label, color, onPress }: { icon: IconName; label: string; color: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <View style={{ width: '25%', padding: 4 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ alignItems: 'center', gap: 6, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 18, paddingVertical: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: tint(color, 15), alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={21} color={color} />
        </View>
        <Text style={[body(12, 700), { color: t.ink, textAlign: 'center' }]} numberOfLines={1}>{label}</Text>
      </Pressable>
    </View>
  );
}

export const petLine = (p: Pet) => [speciesLabel(p.species), p.breed, p.color].filter(Boolean).join(' · ');
