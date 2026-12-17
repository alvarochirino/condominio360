/**
 * «Guardianes del monte» (fase 13, extensión aprobada): sendero con una estación por principio ambiental.
 * Cada situación se responde en el servidor (la correcta no viaja a la app) y suma puntos una sola vez.
 */
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KIDS_GAME_NAME, type KidsPrinciple, type PrincipleAnswerResult } from '@condominio360/shared';
import { api } from '../../src/api';
import { Anim, Note, Prog, Scene, useChip, usePoints } from '../../src/green';
import { Icon, type IconName } from '../../src/Icon';
import { Box, Hdr, Mute, Page } from '../../src/kit';
import { useSheet } from '../../src/pay';
import { body, heading, tint, useTheme } from '../../src/theme';
import { Button, useToast } from '../../src/ui';

const GUARDIAN_BADGE = 'Guardián del monte';

function DoneSheet({ title, r }: { title: string; r: PrincipleAnswerResult }) {
  const { closeSheet } = useSheet();
  const all = r.newBadges.includes(GUARDIAN_BADGE);
  return (
    <View>
      <View style={{ alignItems: 'center' }}>
        <Anim k={all ? 'toborochi' : 'paraba'} size={110} />
        <Text style={[heading(22), { marginTop: 8, textAlign: 'center' }]}>{all ? '¡Sos Guardián del monte!' : '¡Estación completa!'}</Text>
        <Mute center>{all ? 'Completaste todo el sendero. Ganaste la insignia “Guardián del monte”.' : `Terminaste «${title}» y ganaste ${r.added} puntos de guardián.`}</Mute>
      </View>
      <View style={{ marginTop: 12, gap: 8 }}>
        <Button
          block
          title="Volver al sendero"
          onPress={() => {
            closeSheet();
            router.setParams({ s: '' });
          }}
        />
      </View>
    </View>
  );
}

/** Sendero: estaciones unidas por un camino, con su avance. */
function Trail({ list }: { list: KidsPrinciple[] }) {
  const t = useTheme();
  const total = list.reduce((a, p) => a + p.situaciones.length, 0);
  const done = list.reduce((a, p) => a + p.done.length, 0);
  return (
    <>
      <Box style={{ gap: 6, shadowOpacity: 0, elevation: 0 }}>
        <Text style={[body(15, 700), { color: t.ink }]}>{`${done} de ${total} situaciones resueltas`}</Text>
        <Prog p={total ? done / total : 0} style={{ marginHorizontal: 0, marginTop: 4 }} />
        <Mute>Recorré el sendero: en cada estación ayudás a cuidar el monte y el condominio. +10 por acierto y +20 al completar una estación.</Mute>
      </Box>
      <View style={{ marginHorizontal: 16, marginTop: 14 }}>
        {list.map((p, i) => {
          const complete = p.done.length >= p.situaciones.length;
          return (
            <View key={p.id} style={{ flexDirection: 'row', gap: 14 }}>
              <View style={{ alignItems: 'center', width: 56 }}>
                <View style={{ width: 4, height: 14, backgroundColor: i ? tint(t.green, 35) : 'transparent', borderRadius: 2 }} />
                <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: complete ? p.color : tint(p.color, 18), alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: p.color }}>
                  <Icon name={(complete ? 'check' : p.icon) as IconName} size={24} color={complete ? '#fff' : p.color} strokeWidth={complete ? 3 : 1.9} />
                </View>
                {i < list.length - 1 && <View style={{ width: 4, flex: 1, minHeight: 14, backgroundColor: tint(t.green, 35), borderRadius: 2 }} />}
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.setParams({ s: p.id })}
                style={{ flex: 1, marginTop: 14, marginBottom: 6, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 14 }}
              >
                <Text style={[body(12, 700), { color: p.color }]}>{`Estación ${i + 1}`}</Text>
                <Text style={[body(15, 700), { color: t.ink }]}>{p.title}</Text>
                <Text style={[body(13), { color: t.mute }]}>{complete ? '¡Completa!' : `${p.done.length} de ${p.situaciones.length} situaciones`}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </>
  );
}

function Station({ p }: { p: KidsPrinciple }) {
  const t = useTheme();
  const chip = useChip();
  const toast = useToast();
  const points = usePoints();
  const qc = useQueryClient();
  const { sheet } = useSheet();
  const first = p.situaciones.findIndex((_, k) => !p.done.includes(k));
  const [i, setI] = useState(first < 0 ? 0 : first);
  const [sel, setSel] = useState<number | null>(null);
  const [res, setRes] = useState<PrincipleAnswerResult | null>(null);
  const [busy, setBusy] = useState(false);
  const s = p.situaciones[i];
  const answer = async (o: number) => {
    setSel(o);
    setBusy(true);
    try {
      const r = await api.kids.answerPrinciple(p.id, i, o);
      setRes(r);
      points(r);
      if (r.completed) {
        void qc.invalidateQueries({ queryKey: ['kids'] });
        sheet(<DoneSheet title={p.title} r={r} />);
      }
    } catch (e) {
      setSel(null);
      toast(e instanceof Error ? e.message : 'No se pudo responder', 'alert');
    } finally {
      setBusy(false);
    }
  };
  const next = () => {
    setSel(null);
    setRes(null);
    if (i + 1 < p.situaciones.length) setI(i + 1);
    else router.setParams({ s: '' });
  };
  const retry = () => {
    setSel(null);
    setRes(null);
  };
  return (
    <>
      <View style={{ marginHorizontal: 16, borderRadius: 22, padding: 16, backgroundColor: tint(p.color, 14), flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: p.color, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={p.icon as IconName} size={24} color="#fff" />
        </View>
        <Text style={[body(14), { color: t.ink, flex: 1 }]}>{p.intro}</Text>
      </View>
      <Prog p={(i + (res?.correct ? 1 : 0)) / p.situaciones.length} style={{ marginTop: 14 }} />
      <View style={{ marginHorizontal: 16, marginTop: 14 }}>
        {s.escena ? <Scene k={s.escena} width="100%" height={150} radius={20} /> : null}
        <Mute style={{ marginTop: 12 }}>{`Situación ${i + 1} de ${p.situaciones.length}${p.done.includes(i) ? ' · ya la resolviste' : ''}`}</Mute>
        <Text style={[heading(20), { color: t.ink, marginTop: 6, marginBottom: 14, lineHeight: 25 }]}>{s.texto}</Text>
        <View style={{ gap: 10 }}>
          {s.opciones.map((o, k) => {
            const right = res && k === res.answer;
            const wrong = res && sel === k && k !== res.answer;
            return (
              <Pressable
                key={k}
                accessibilityRole="button"
                disabled={sel !== null || busy}
                onPress={() => answer(k)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderColor: right ? t.green : wrong ? t.red : t.line, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 14, backgroundColor: t.card }}
              >
                {chip('plain', 'ABCD'[k])}
                <Text style={[body(15, 700), { color: t.ink, flex: 1 }]}>{o}</Text>
                {right ? <Icon name="check" size={22} color={t.green} strokeWidth={3} /> : null}
              </Pressable>
            );
          })}
        </View>
        {res && (
          <>
            <Box style={{ marginHorizontal: 0, marginTop: 14, borderColor: res.correct ? t.line : t.red, shadowOpacity: 0, elevation: 0 }}>
              <Text style={[body(15, 700), { color: t.ink }]}>{res.correct ? '¡Eso es, guardián!' : 'Casi… pensalo de nuevo'}</Text>
              <Mute style={{ marginTop: 4 }}>{res.explica}</Mute>
            </Box>
            <View style={{ marginTop: 12, gap: 8 }}>
              {res.correct ? (
                <Button block title={i + 1 < p.situaciones.length ? 'Siguiente' : 'Volver al sendero'} onPress={next} />
              ) : (
                <Button block title="Probar otra vez" onPress={retry} />
              )}
            </View>
          </>
        )}
      </View>
    </>
  );
}

export default function Principios() {
  const { s } = useLocalSearchParams<{ s?: string }>();
  const home = useQuery({ queryKey: ['kids', 'home'], queryFn: () => api.kids.home() });
  const list = home.data?.principles ?? [];
  const p = s ? list.find((x) => x.id === s) : undefined;
  return (
    <Page>
      <Hdr title={p ? p.title : KIDS_GAME_NAME} />
      {p ? <Station key={p.id} p={p} /> : home.data ? <Trail list={list} /> : null}
      {!p && home.data && !list.length && <Mute style={{ marginHorizontal: 20 }}>Pronto hay estaciones nuevas en el sendero.</Mute>}
      <Note>Juego educativo de ejemplo. Las estaciones las edita la administración del condominio.</Note>
      <View style={{ height: 24 }} />
    </Page>
  );
}
