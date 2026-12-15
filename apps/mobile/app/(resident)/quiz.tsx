import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import type { QuizAnswerResult } from '@condominio360/shared';
import { api } from '../../src/api';
import { Anim, Prog, usePoints, useChip } from '../../src/green';
import { Icon } from '../../src/Icon';
import { Box, Hdr, Mute, Page } from '../../src/kit';
import { body, heading, useTheme } from '../../src/theme';
import { Button, useToast } from '../../src/ui';

/** Juego «¿Qué harías vos?» / «Reto ciudadano» (prototipo `P.quiz`): la respuesta se valida en el servidor. */
export default function Quiz() {
  const t = useTheme();
  const chip = useChip();
  const toast = useToast();
  const points = usePoints();
  const home = useQuery({ queryKey: ['kids', 'home'], queryFn: () => api.kids.home() });
  const [i, setI] = useState(0);
  const [ok, setOk] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const [res, setRes] = useState<QuizAnswerResult | null>(null);
  const h = home.data;
  if (!h) return <Page><Hdr title="" /></Page>;
  const set = h.quiz.filter((q) => q.audience === h.mode);
  const title = h.mode === 'joven' ? 'Reto ciudadano' : '¿Qué harías vos?';
  const again = () => {
    setI(0);
    setOk(0);
    setSel(null);
    setRes(null);
  };

  if (i >= set.length)
    return (
      <Page>
        <Hdr title="¡Terminaste!" />
        <View style={{ alignItems: 'center', marginHorizontal: 16 }}>
          <View style={{ marginVertical: 10 }}>
            <Anim k="paraba" size={120} />
          </View>
          <Text style={[heading(22), { color: t.ink }]}>{`${ok} de ${set.length} correctas`}</Text>
          <Mute center>{ok >= 4 ? '¡Sos un vecino 10, pues!' : 'Bien ahí. Probá de nuevo y sumá más puntos.'}</Mute>
        </View>
        <View style={{ marginHorizontal: 16, marginTop: 14, gap: 8 }}>
          <Button block title="Jugar otra vez" onPress={again} />
          <Button block variant="soft" title="Volver al rincón" onPress={() => router.back()} />
        </View>
      </Page>
    );

  const it = set[i];
  const answer = async (o: number) => {
    setSel(o);
    try {
      const r = await api.kids.answer(it.id, o);
      setRes(r);
      if (r.correct) setOk(ok + 1);
      points(r);
    } catch (e) {
      setSel(null);
      toast(e instanceof Error ? e.message : 'No se pudo responder', 'alert');
    }
  };
  return (
    <Page>
      <Hdr title={title} />
      <Prog p={i / set.length} style={{ marginTop: 0 }} />
      <View style={{ marginHorizontal: 16, marginTop: 14 }}>
        <Mute>{`Pregunta ${i + 1} de ${set.length}`}</Mute>
        <Text style={[heading(21), { color: t.ink, marginTop: 6, marginBottom: 14, lineHeight: 25 }]}>{it.question}</Text>
        <View style={{ gap: 10 }}>
          {it.options.map((o, k) => {
            const right = res && k === res.answer;
            const wrong = res && sel === k && k !== res.answer;
            return (
              <Pressable
                key={k}
                accessibilityRole="button"
                disabled={sel !== null}
                onPress={() => answer(k)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderColor: right ? t.green : wrong ? t.red : t.line, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: t.card }}
              >
                {chip('plain', 'ABC'[k])}
                <Text style={[body(15, 700), { color: t.ink, flex: 1 }]}>{o}</Text>
                {right ? <Icon name="check" size={22} color={t.green} strokeWidth={3} /> : null}
              </Pressable>
            );
          })}
        </View>
        {res && (
          <>
            <Box style={{ marginHorizontal: 0, marginTop: 14, borderColor: res.correct ? t.line : t.red, shadowOpacity: 0, elevation: 0 }}>
              <Text style={[body(15, 700), { color: t.ink }]}>{res.correct ? '¡Eso es!' : 'Casi…'}</Text>
              <Mute style={{ marginTop: 4 }}>{res.explain}</Mute>
            </Box>
            <View style={{ marginTop: 12 }}>
              <Button
                block
                title="Siguiente"
                onPress={() => {
                  setI(i + 1);
                  setSel(null);
                  setRes(null);
                }}
              />
            </View>
          </>
        )}
      </View>
    </Page>
  );
}
