import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SvgXml } from 'react-native-svg';
import { api } from '../../src/api';
import { Anim, BINS, Prog, WASTE, usePoints } from '../../src/green';
import { Hdr, Mute, Page } from '../../src/kit';
import { heading, useTheme } from '../../src/theme';
import { Button } from '../../src/ui';

/** Juego «Separá la basura» (prototipo `P.waste`, acción `wbin`). */
export default function Waste() {
  const t = useTheme();
  const points = usePoints();
  const [i, setI] = useState(0);
  const [ok, setOk] = useState(0);
  const [fb, setFb] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  if (i >= WASTE.length)
    return (
      <Page>
        <Hdr title="¡Basura separada!" />
        <View style={{ alignItems: 'center', marginHorizontal: 16 }}>
          <View style={{ marginVertical: 10 }}>
            <Anim k="peta" size={120} />
          </View>
          <Text style={[heading(22), { color: t.ink }]}>{`${ok} de ${WASTE.length} bien separados`}</Text>
          <Mute center>La peta del curichi te agradece. Cada cosa en su lugar se puede reciclar o tratar bien.</Mute>
        </View>
        <View style={{ marginHorizontal: 16, marginTop: 14, gap: 8 }}>
          <Button
            block
            title="Jugar otra vez"
            onPress={() => {
              setI(0);
              setOk(0);
              setFb('');
            }}
          />
          <Button block variant="soft" title="Volver al rincón" onPress={() => router.back()} />
        </View>
      </Page>
    );

  const it = WASTE[i];
  const pick = async (bin: string) => {
    const good = it[1] === bin;
    const right = BINS.find((b) => b[0] === it[1])![1].toLowerCase();
    if (good) setOk(ok + 1);
    setFb(good ? `¡Eso! Va en ${right}.` : `Casi: va en ${right}.`);
    setI(i + 1);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setFb(good ? '¡Bien! ¿Y este?' : 'Ahora este:'), 900);
    if (good) points(await api.kids.award('waste'));
  };
  return (
    <Page>
      <Hdr title="Separá la basura" />
      <Prog p={i / WASTE.length} style={{ marginTop: 0 }} />
      <View style={{ marginHorizontal: 16, marginTop: 14 }}>
        <View style={{ alignItems: 'center', backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 22, padding: 14, marginBottom: 12 }}>
          <SvgXml xml={`<svg viewBox="0 0 120 120">${it[2]}</svg>`} width={110} height={110} />
          <Text style={[heading(20, 800), { color: t.ink }]}>{it[0]}</Text>
          <Mute center>{fb || '¿En qué basurero va?'}</Mute>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {BINS.map(([k, label, bg]) => (
            <Pressable key={k} accessibilityRole="button" onPress={() => pick(k)} style={{ width: '48.5%', minHeight: 74, borderRadius: 18, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', padding: 8 }}>
              <Text style={[heading(14, 800, 0), { color: '#fff', textAlign: 'center' }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <Mute center style={{ marginTop: 10 }}>{`Aciertos: ${ok}`}</Mute>
      </View>
    </Page>
  );
}
