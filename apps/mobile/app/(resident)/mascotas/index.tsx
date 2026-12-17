/**
 * Mascotas (fase 14, extensión aprobada — ADR 0004): inicio del dueño. Botón de emergencia arriba (como el
 * `.sos` de KuraVet), mis mascotas, dosis de hoy, atajos y reservas activas.
 */
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PET_SERVICE_KINDS, type PetServiceKind } from '@condominio360/shared';
import { api } from '../../../src/api';
import { timeLaPaz, shortD, dateLaPaz } from '../../../src/format';
import { Icon, type IconName } from '../../../src/Icon';
import { Box, H3, Hdr, Item, Mute, Page } from '../../../src/kit';
import { useSheet } from '../../../src/pay';
import { BookingPill, PetAvatar, RulesSheet, Shortcut, speciesLabel, VetsSheet } from '../../../src/pets';
import { body, heading, tint, useTheme } from '../../../src/theme';
import { Button, ErrorText, useToast } from '../../../src/ui';

export default function Mascotas() {
  const t = useTheme();
  const qc = useQueryClient();
  const toast = useToast();
  const { sheet } = useSheet();
  const q = useQuery({ queryKey: ['pets', 'home'], queryFn: () => api.pets.home() });
  const take = useMutation({
    mutationFn: (id: string) => api.pets.takeDose(id),
    onSuccess: () => {
      toast('Dosis marcada. ¡Bien ahí!', 'check');
      void qc.invalidateQueries({ queryKey: ['pets'] });
    },
    onError: (e) => toast(e instanceof Error ? e.message : 'No se pudo marcar', 'alert'),
  });
  const h = q.data;
  const first = h?.pets[0];
  const goPet = (tab: string) => (first ? router.push({ pathname: '/(resident)/mascotas/[id]', params: { id: first.id, tab } }) : router.push('/(resident)/mascotas/nueva'));
  const goService = (k: PetServiceKind) => router.push({ pathname: '/(resident)/mascotas/servicios', params: { kind: k } });
  const svcColor: Record<PetServiceKind, string> = { PASEO: t.green, BANO_CORTE: '#0b7a96', HOSPEDAJE: '#5b3fa0', TRANSPORTE: '#b88300' };

  return (
    <Page>
      <Hdr title="Mascotas" />
      {/* Emergencia: siempre arriba, sin pasos previos ni pagos. */}
      <Pressable
        accessibilityRole="button"
        onPress={() => sheet(<VetsSheet vets={h?.vets ?? []} emergency />)}
        style={{ marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.red, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16 }}
      >
        <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#ffffff33', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="phone" size={22} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[body(16, 700), { color: '#fff', fontWeight: '800' }]}>Emergencia veterinaria</Text>
          <Text style={[body(13), { color: '#fff', opacity: 0.9 }]}>Veterinarias 24 h a un toque</Text>
        </View>
        <Text style={[body(18), { color: '#fff' }]}>›</Text>
      </Pressable>

      <H3 style={{ marginTop: 22, marginBottom: 10, marginHorizontal: 20 }}>Mis mascotas</H3>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}>
        {h?.pets.map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/(resident)/mascotas/[id]', params: { id: p.id } })}
            style={{ width: 120, alignItems: 'center', gap: 6, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 20, paddingVertical: 14 }}
          >
            <PetAvatar pet={p} size={62} />
            <Text style={[body(15, 700), { color: t.ink }]} numberOfLines={1}>{p.name}</Text>
            <Text style={[body(12), { color: t.mute }]}>{speciesLabel(p.species)}</Text>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/(resident)/mascotas/nueva')}
          style={{ width: 120, alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1.5, borderStyle: 'dashed', borderColor: t.green, borderRadius: 20, paddingVertical: 14 }}
        >
          <View style={{ width: 62, height: 62, borderRadius: 31, backgroundColor: tint(t.green, 14), alignItems: 'center', justifyContent: 'center' }}>
            <Text style={[heading(30), { color: t.green }]}>+</Text>
          </View>
          <Text style={[body(14, 700), { color: t.green }]}>Agregar</Text>
        </Pressable>
      </ScrollView>
      {q.error ? <View style={{ marginHorizontal: 16 }}><ErrorText error={q.error} /></View> : null}

      {!!h?.vaccinesDue && (
        <Pressable accessibilityRole="button" onPress={() => goPet('vacunas')} style={{ marginHorizontal: 16, marginTop: 12, flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: tint(t.sun, 20), borderRadius: 16, padding: 12 }}>
          <Icon name="syringe" size={20} color={t.waitInk} />
          <Text style={[body(14, 700), { color: t.waitInk, flex: 1 }]}>{`${h.vaccinesDue} vacuna${h.vaccinesDue > 1 ? 's' : ''} vencida${h.vaccinesDue > 1 ? 's' : ''} o por vencer`}</Text>
          <Text style={[body(15), { color: t.waitInk }]}>›</Text>
        </Pressable>
      )}

      {!!h?.todayDoses.length && (
        <>
          <H3 style={{ marginTop: 22, marginBottom: 10, marginHorizontal: 20 }}>Dosis de hoy</H3>
          <View style={{ gap: 10, marginHorizontal: 16 }}>
            {h.todayDoses.map((d) => (
              <Item
                key={d.id}
                lead={<View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: tint('#0b7a96', 14), alignItems: 'center', justifyContent: 'center' }}><Icon name="pill" size={22} color="#0b7a96" /></View>}
                title={`${timeLaPaz(d.dueAt)} · ${d.petName}`}
                sub={`${d.treatmentName} · ${d.dose}`}
                end={
                  d.takenAt ? (
                    <Icon name="check" size={22} color={t.green} strokeWidth={3} />
                  ) : (
                    <Button small title="Dada" disabled={!d.canMark || take.isPending} onPress={() => take.mutate(d.id)} />
                  )
                }
              />
            ))}
          </View>
        </>
      )}

      <H3 style={{ marginTop: 22, marginBottom: 6, marginHorizontal: 20 }}>Atajos</H3>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: 12 }}>
        <Shortcut icon="syringe" label="Vacunas" color={t.red} onPress={() => goPet('vacunas')} />
        <Shortcut icon="pill" label="Tratamientos" color="#0b7a96" onPress={() => goPet('tratamientos')} />
        {PET_SERVICE_KINDS.map((k) => (
          <Shortcut key={k.key} icon={k.icon as IconName} label={k.label} color={svcColor[k.key]} onPress={() => goService(k.key)} />
        ))}
        <Shortcut icon="book" label="Consejos" color={t.green} onPress={() => router.push('/(resident)/mascotas/consejos')} />
        <Shortcut icon="phone" label="Veterinarias" color={t.red} onPress={() => sheet(<VetsSheet vets={h?.vets ?? []} />)} />
        <Shortcut icon="paw" label="Normas" color="#b07a46" onPress={() => sheet(<RulesSheet rules={h?.rules ?? []} />)} />
      </View>

      {!!h?.bookings.length && (
        <>
          <H3 style={{ marginTop: 22, marginBottom: 10, marginHorizontal: 20 }}>Reservas activas</H3>
          <View style={{ gap: 10, marginHorizontal: 16 }}>
            {h.bookings.map((b) => (
              <Item
                key={b.id}
                lead={<View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name={(PET_SERVICE_KINDS.find((k) => k.key === b.kind)?.icon ?? 'paw') as IconName} size={22} color={t.green} /></View>}
                title={`${b.itemName} · ${b.petName}`}
                sub={`${shortD(dateLaPaz(b.startAt))}${b.nights ? ` · ${b.nights} noche${b.nights > 1 ? 's' : ''}` : ` · ${timeLaPaz(b.startAt)}`}${b.billing === 'PAGO_AHORA' && b.paid === false ? ' · falta pagar' : ''}`}
                end={<BookingPill s={b.status} />}
                onPress={() => router.push({ pathname: '/(resident)/mascotas/[id]', params: { id: b.petId, tab: 'servicios' } })}
              />
            ))}
          </View>
        </>
      )}

      {h && !h.pets.length && (
        <Box style={{ marginTop: 16, alignItems: 'center', gap: 8, shadowOpacity: 0, elevation: 0 }}>
          <Icon name="paw" size={36} color={t.green} />
          <Text style={[body(15, 700), { color: t.ink, textAlign: 'center' }]}>Registrá a tu mascota</Text>
          <Mute center>Llevá su carnet de vacunas, sus tratamientos y reservá paseo, baño, hospedaje o transporte.</Mute>
          <Button title="Agregar mascota" icon="paw" onPress={() => router.push('/(resident)/mascotas/nueva')} />
        </Box>
      )}
      <View style={{ height: 24 }} />
    </Page>
  );
}
