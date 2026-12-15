import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { api } from '../../src/api';
import { ANIM, ANIM_NAME, Anim, usePoints } from '../../src/green';
import { Icon } from '../../src/Icon';
import { Box, Hdr, Mute, Page } from '../../src/kit';
import { body, useTheme } from '../../src/theme';
import { Button } from '../../src/ui';

type Card = { k: string; up: boolean; ok: boolean };
const deal = (): Card[] => {
  const d = [...Object.keys(ANIM), ...Object.keys(ANIM)].map((k) => ({ k, up: false, ok: false }));
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
};

/** Juego «Memoria del monte» (prototipo `P.mem`, acción `mflip`). */
export default function Mem() {
  const t = useTheme();
  const points = usePoints();
  const [cards, setCards] = useState<Card[]>(deal);
  const [tries, setTries] = useState(0);
  const lock = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const done = cards.every((c) => c.ok);

  const flip = (i: number) => {
    const c = cards[i];
    if (lock.current || c.up || c.ok) return;
    const next = cards.map((x, k) => (k === i ? { ...x, up: true } : x));
    const up = next.filter((x) => x.up && !x.ok);
    if (up.length < 2) return setCards(next);
    setTries(tries + 1);
    if (up[0].k === up[1].k) {
      setCards(next.map((x) => (x.up && !x.ok ? { ...x, ok: true, up: false } : x)));
      api.kids.award('mem').then(points, () => undefined);
    } else {
      lock.current = true;
      setCards(next);
      timer.current = setTimeout(() => {
        setCards((cs) => cs.map((x) => (x.ok ? x : { ...x, up: false })));
        lock.current = false;
      }, 900);
    }
  };

  return (
    <Page>
      <Hdr title="Memoria del monte" />
      <View style={{ marginHorizontal: 16 }}>
        <Mute style={{ marginBottom: 10 }}>{`Encontrá las parejas de árboles y animales del oriente cruceño. Intentos: ${tries}`}</Mute>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {cards.map((c, i) => {
            const face = c.up || c.ok;
            return (
              <Pressable key={i} accessibilityRole="button" accessibilityLabel={face ? ANIM_NAME[c.k] : 'Carta tapada'} onPress={() => flip(i)} style={{ width: '31.6%', aspectRatio: 3 / 4, borderRadius: 16, overflow: 'hidden' }}>
                {face ? (
                  <View style={{ flex: 1, backgroundColor: t.card, borderWidth: 2, borderColor: c.ok ? t.green : t.line, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                    <Anim k={c.k} size={64} />
                    <Text style={[body(12, 700), { color: t.ink }]}>{ANIM_NAME[c.k]}</Text>
                  </View>
                ) : (
                  <LinearGradient colors={['#18764a', '#06839a']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="leaf" size={40} color="#ffffff99" strokeWidth={1.6} />
                  </LinearGradient>
                )}
              </Pressable>
            );
          })}
        </View>
        {done && (
          <Box style={{ marginHorizontal: 0, marginTop: 14, alignItems: 'center', shadowOpacity: 0, elevation: 0 }}>
            <Text style={[body(15, 700), { color: t.ink }]}>{`¡Lo lograste en ${tries} intentos!`}</Text>
            <Mute center style={{ marginTop: 4, marginBottom: 10 }}>El jochi esparce semillas y la paraba anida en árboles grandes: por eso cuidamos el monte.</Mute>
            <View style={{ alignSelf: 'stretch' }}>
              <Button
                block
                title="Jugar otra vez"
                onPress={() => {
                  setCards(deal());
                  setTries(0);
                }}
              />
            </View>
          </Box>
        )}
      </View>
      <View style={{ height: 24 }} />
    </Page>
  );
}
