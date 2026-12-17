/** Consejos pa’ tus mascotas (fase 14): por especie y edad, con «¿te sirvió?». */
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PET_TIP_KINDS, type PetTip, type PetTipKind } from '@condominio360/shared';
import { api } from '../../../src/api';
import { Icon } from '../../../src/Icon';
import { Hdr, Mute, Page, Pill } from '../../../src/kit';
import { Note } from '../../../src/green';
import { body, tint, useTheme } from '../../../src/theme';
import { ErrorText } from '../../../src/ui';

function Tip({ tip }: { tip: PetTip }) {
  const t = useTheme();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const read = useMutation({ mutationFn: (helpful?: boolean) => api.pets.readTip(tip.id, helpful), onSuccess: () => void qc.invalidateQueries({ queryKey: ['pets', 'tips'] }) });
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        setOpen(!open);
        if (!tip.read) read.mutate(undefined);
      }}
      style={{ backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 18, padding: 14, gap: 6 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {!tip.read && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.green }} />}
        <Text style={[body(15, 700), { color: t.ink, flex: 1 }]}>{tip.title}</Text>
        <Text style={[body(15), { color: t.mute }]}>{open ? '–' : '+'}</Text>
      </View>
      {!!tip.forPets.length && <Text style={[body(12), { color: t.mute }]}>{`Pa’ ${tip.forPets.join(' y ')}`}</Text>}
      {open && (
        <>
          <Text style={[body(14), { color: t.ink, lineHeight: 20 }]}>{tip.body}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
            <Text style={[body(13), { color: t.mute, flex: 1 }]}>¿Te sirvió?</Text>
            {[true, false].map((v) => {
              const on = tip.helpful === v;
              return (
                <Pressable key={String(v)} accessibilityRole="button" onPress={() => read.mutate(v)} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: on ? tint(t.green, 18) : t.soft }}>
                  <Text style={[body(13, 700), { color: on ? t.green : t.ink }]}>{v ? 'Sí' : 'No'}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </Pressable>
  );
}

export default function Consejos() {
  const t = useTheme();
  const q = useQuery({ queryKey: ['pets', 'tips'], queryFn: () => api.pets.tips() });
  const kinds = Object.keys(PET_TIP_KINDS) as PetTipKind[];
  const [k, setK] = useState<PetTipKind | 'ALL'>('ALL');
  const list = (q.data ?? []).filter((x) => k === 'ALL' || x.kind === k);
  return (
    <Page>
      <Hdr title="Consejos" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginHorizontal: 16, marginBottom: 12 }}>
        {(['ALL', ...kinds] as const).map((x) => (
          <Pressable key={x} accessibilityRole="button" onPress={() => setK(x)}>
            <Pill label={x === 'ALL' ? 'Todos' : PET_TIP_KINDS[x]} bg={k === x ? t.green : t.soft} color={k === x ? '#fff' : t.ink} />
          </Pressable>
        ))}
      </View>
      <View style={{ gap: 10, marginHorizontal: 16 }}>
        {list.map((x) => <Tip key={x.id} tip={x} />)}
        {q.data && !list.length && (
          <View style={{ alignItems: 'center', gap: 8, padding: 20 }}>
            <Icon name="book" size={30} color={t.mute} />
            <Mute center>No hay consejos en esta categoría pa’ tus mascotas.</Mute>
          </View>
        )}
        <ErrorText error={q.error} />
      </View>
      <Note>Consejos generales de cuidado. Ante cualquier síntoma, consultá a tu veterinaria.</Note>
      <View style={{ height: 24 }} />
    </Page>
  );
}
