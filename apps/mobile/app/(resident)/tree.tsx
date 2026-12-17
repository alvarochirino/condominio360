import { useState } from 'react';
import { Image, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { SvgXml } from 'react-native-svg';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TreeDetail } from '@condominio360/shared';
import { api } from '../../src/api';
import { Pick } from '../../src/community';
import { dateLaPaz, fmt, laPaz, shortD } from '../../src/format';
import { Anim, treeArt, useChip, usePoints } from '../../src/green';
import { Icon, type IconName } from '../../src/Icon';
import { Box, H3, Hdr, Mute, Page } from '../../src/kit';
import { body, heading, useTheme } from '../../src/theme';
import { Button, ErrorText, Field, useToast } from '../../src/ui';

const CARE: ['REGAR' | 'HOJAS' | 'PLAGAS', IconName, string, string, number][] = [
  ['REGAR', 'drop', 'Regar', '10 litros al pie · cada 3 días si no llueve', 10],
  ['HOJAS', 'leaf', 'Poner hojarasca', 'Guarda la humedad del suelo', 15],
  ['PLAGAS', 'alert', 'Revisar hojas', '¿Hay hormigas o manchas?', 5],
];

/** `.opt` sin radio: ícono, texto y chip de puntos. */
function CareRow({ icon, title, sub, pts, disabled, onPress, children }: { icon: IconName; title: string; sub?: string; pts: number; disabled: boolean; onPress?: () => void; children?: React.ReactNode }) {
  const t = useTheme();
  const chip = useChip();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      disabled={disabled || !onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderColor: t.line, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: t.card, opacity: disabled ? 0.5 : 1 }}
    >
      <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={20} color={t.green} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[body(15, 700), { color: t.ink }]}>{title}</Text>
        {!!sub && <Text style={[body(13), { color: t.mute, lineHeight: 22 }]}>{sub}</Text>}
        {children}
      </View>
      {chip('ok', `+${pts}`)}
    </Pressable>
  );
}

/** Ficha del árbol (prototipo `P.tree`): carnet, adopción, cuidados, crecimiento y bitácora. */
export default function Tree() {
  const t = useTheme();
  const chip = useChip();
  const toast = useToast();
  const points = usePoints();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ['tree', id], queryFn: () => api.green.tree(id) });
  const green = useQuery({ queryKey: ['green'], queryFn: () => api.green.summary() });
  const kids = useQuery({ queryKey: ['kids', 'profiles'], queryFn: () => api.kids.profiles() });
  const [kidId, setKidId] = useState<string>('');
  const [nick, setNick] = useState('');
  const [h, setH] = useState('');

  const done = (r: TreeDetail & { award: Parameters<typeof points>[0] }) => {
    qc.setQueryData(['tree', id], r);
    qc.invalidateQueries({ queryKey: ['green'] });
    qc.invalidateQueries({ queryKey: ['agenda'] });
    points(r.award);
  };
  const onErr = (e: unknown) => toast(e instanceof Error ? e.message : 'No se pudo guardar', 'alert');
  const adopt = useMutation({ mutationFn: () => api.green.adopt(id, { kidId: kidId || kids.data![0].id, nickname: nick.trim() || undefined }), onSuccess: done, onError: onErr });
  const care = useMutation({ mutationFn: (k: 'REGAR' | 'HOJAS' | 'PLAGAS') => api.green.care(id, k), onSuccess: done, onError: onErr });
  const measure = useMutation({
    mutationFn: () => {
      const v = Number(h.replace(',', '.'));
      if (!(v > 0 && v < 20)) throw new Error('Poné la altura en metros, por ejemplo 1,45.');
      return api.green.measure(id, v);
    },
    onSuccess: (r) => {
      setH('');
      done(r);
    },
    onError: onErr,
  });
  const photo = useMutation({
    mutationFn: async () => {
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
      if (res.canceled || !res.assets[0]) return null;
      const a = res.assets[0];
      const form = new FormData();
      if (Platform.OS === 'web') form.append('file', await (await fetch(a.uri)).blob(), a.fileName ?? 'arbol.jpg');
      else form.append('file', { uri: a.uri, name: a.fileName ?? 'arbol.jpg', type: a.mimeType ?? 'image/jpeg' } as unknown as Blob);
      const up = await api.files.upload(form);
      return api.green.photo(id, up.url);
    },
    onSuccess: (r) => r && done(r),
    onError: onErr,
  });

  const tr = q.data;
  if (!tr) return <Page><Hdr title="" />{q.error ? <ErrorText error={q.error} /> : null}</Page>;
  const col = green.data?.species.find((s) => s.key === tr.speciesKey)?.color ?? t.green;
  const hNow = tr.heightM ?? 0.5;
  const dd = tr.lastWateredAt ? Math.round((Date.parse(laPaz().date) - Date.parse(dateLaPaz(tr.lastWateredAt))) / 86_400_000) : 99;
  const mxh = Math.max(0.1, ...tr.heights.map((x) => x.m)) * 1.15;
  const can = tr.mine;
  return (
    <Page>
      <Hdr title={`${tr.speciesName} ${tr.code}`} />
      <View style={{ marginHorizontal: 16 }}>
        <Box style={{ marginHorizontal: 0, flexDirection: 'row', gap: 14, alignItems: 'center', shadowOpacity: 0, elevation: 0 }}>
          <LinearGradient colors={['#e2f3e8', '#c2e4cd']} style={{ width: 110, height: 120, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end' }}>
            <SvgXml xml={treeArt(col, hNow, 110, 120)} width={110} height={120} />
          </LinearGradient>
          <View style={{ flex: 1, alignItems: 'flex-start' }}>
            <Text style={[heading(19, 800), { color: t.ink }]}>{tr.speciesName}</Text>
            <Text style={[body(13), { color: t.mute, fontStyle: 'italic', lineHeight: 21 }]}>{tr.scientific}</Text>
            <Text style={[body(13), { color: t.mute, lineHeight: 21 }]}>{`${tr.area} · plantado ${tr.planted ?? ''}`}</Text>
            <View style={{ marginTop: 6 }}>{chip(dd > 3 ? 'red' : 'info', dd === 0 ? 'Regado hoy' : dd === 1 ? 'Regado ayer' : `Sin agua hace ${dd} días`)}</View>
          </View>
        </Box>

        {tr.kidName ? (
          <LinearGradient colors={['#fff6d6', '#fde7f1']} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={{ marginTop: 12, borderRadius: 22, padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Text style={[body(12, 700), { color: '#7d5900' }]}>Carnet de guardián</Text>
              <Text style={[heading(20, 800), { color: '#1d2426' }]}>{tr.kidName}</Text>
              <Text style={[body(13), { color: '#1d2426' }]}>{`Guardián del ${tr.speciesName.toLowerCase()} ${tr.code}`}</Text>
            </View>
            <Anim k={tr.speciesKey === 'toborochi' ? 'toborochi' : 'tajibo'} size={64} />
          </LinearGradient>
        ) : (
          <Box style={{ marginHorizontal: 0, marginTop: 12, shadowOpacity: 0, elevation: 0 }}>
            <Text style={[body(15, 700), { color: t.ink }]}>Adoptá este árbol</Text>
            <Mute style={{ marginTop: 4, marginBottom: 10 }}>Tu velatacú será su guardián: lo riega, le pone hojarasca, lo mide cada mes y gana puntos.</Mute>
            {kids.data && kids.data.length > 0 ? (
              <View style={{ gap: 12 }}>
                <Pick label="¿Quién lo va a cuidar?" value={kidId || kids.data[0].id} options={kids.data.map((k) => ({ key: k.id, label: k.name }))} onChange={setKidId} />
                <Field label="Ponele un nombre al árbol (opcional)" value={nick} onChangeText={setNick} placeholder="Ej. Florcita" />
                <Button block icon="tree" title="Adoptar" loading={adopt.isPending} onPress={() => adopt.mutate()} />
              </View>
            ) : (
              <Button block variant="soft" icon="kid" title="Registrá a tus velatacuses" onPress={() => router.push('/(resident)/velatacuses')} />
            )}
          </Box>
        )}

        <H3 style={{ marginTop: 18, marginBottom: 8 }}>Cuidados de hoy</H3>
        <View style={{ gap: 10 }}>
          {CARE.map(([k, icon, title, sub, pts]) => (
            <CareRow key={k} icon={icon} title={title} sub={sub} pts={pts} disabled={!can || care.isPending} onPress={() => care.mutate(k)} />
          ))}
          <CareRow icon="tree" title="Medir altura" pts={20} disabled={!can}>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 6, alignItems: 'center' }}>
              <TextInput
                value={h}
                onChangeText={setH}
                editable={can}
                keyboardType="decimal-pad"
                placeholder="m"
                placeholderTextColor={t.mute}
                accessibilityLabel="Altura en metros"
                style={[body(15), { width: 148, minHeight: 44, borderWidth: 1.5, borderColor: t.line, borderRadius: 12, paddingHorizontal: 12, color: t.ink, backgroundColor: t.card }]}
              />
              <Button small title="Guardar" disabled={!can} loading={measure.isPending} onPress={() => measure.mutate()} />
            </View>
          </CareRow>
          <CareRow icon="camera" title="Sacarle una foto" sub="Pa’ ver cómo crece" pts={10} disabled={!can || photo.isPending} onPress={() => photo.mutate()} />
        </View>
        {!!tr.photoUrl && <Image source={{ uri: tr.photoUrl }} accessibilityLabel="Foto del árbol" style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 18, marginTop: 12 }} />}

        <H3 style={{ marginTop: 18, marginBottom: 8 }}>Cómo va creciendo</H3>
        <Box style={{ marginHorizontal: 0, shadowOpacity: 0, elevation: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, height: 110 }}>
            {tr.heights.map((x) => (
              <View key={x.at} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%', gap: 4 }}>
                <Text style={[body(12, 700), { color: t.ink }]}>{`${fmt(x.m, 2)} m`}</Text>
                <View style={{ width: '100%', maxWidth: 38, height: (x.m / mxh) * 80, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: t.green }} />
                <Text style={[body(11), { color: t.mute }]}>{shortD(dateLaPaz(x.at))}</Text>
              </View>
            ))}
          </View>
        </Box>

        <H3 style={{ marginTop: 18, marginBottom: 8 }}>Bitácora</H3>
        <View style={{ backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 20, paddingVertical: 4, paddingHorizontal: 14 }}>
          {tr.log.length === 0 ? (
            <View style={{ paddingVertical: 11 }}>
              <Text style={[body(14), { color: t.mute }]}>Todavía sin cuidados registrados.</Text>
            </View>
          ) : (
            tr.log.map((l, i) => (
              <View key={l.id} style={{ paddingVertical: 11, borderBottomWidth: i < tr.log.length - 1 ? 1 : 0, borderColor: t.line }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                  <Text style={[body(14), { color: t.ink, flex: 1 }]}>{l.text}</Text>
                  <Text style={[body(14, 700), { color: t.green, fontVariant: ['tabular-nums'] }]}>{`+${l.points}`}</Text>
                </View>
                <Text style={[body(12), { color: t.mute }]}>{shortD(dateLaPaz(l.at))}</Text>
              </View>
            ))
          )}
        </View>
      </View>
      <View style={{ height: 24 }} />
    </Page>
  );
}
