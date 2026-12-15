import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../src/api';
import { Anim, Prog, Scene, usePoints } from '../../src/green';
import { Hdr, Mute, Page } from '../../src/kit';
import { useSheet } from '../../src/pay';
import { body, heading, useTheme } from '../../src/theme';
import { Button } from '../../src/ui';

/** Cada escena dura 5 s (prototipo: `G.vt` hasta 5). */
const SCENE_S = 5;

function DoneSheet() {
  const { closeSheet } = useSheet();
  return (
    <View>
      <View style={{ alignItems: 'center' }}>
        <Anim k="toborochi" size={110} />
        <Text style={[heading(22), { marginTop: 8 }]}>¡Video terminado!</Text>
        <Mute center>Ganaste 30 puntos de guardián.</Mute>
      </View>
      <View style={{ marginTop: 12 }}>
        <Button block title="Seguir" onPress={closeSheet} />
      </View>
    </View>
  );
}

/** Video animado (prototipo `P.video`): escenas con subtítulo, avance y puntos al terminar. */
export default function Video() {
  const t = useTheme();
  const { sheet } = useSheet();
  const points = usePoints();
  const { id } = useLocalSearchParams<{ id: string }>();
  const home = useQuery({ queryKey: ['kids', 'home'], queryFn: () => api.kids.home() });
  const v = home.data?.videos.find((x) => x.id === id);
  const [vi, setVi] = useState(0);
  const [vt, setVt] = useState(0);
  const [play, setPlay] = useState(true);

  const end = async () => {
    setPlay(false);
    setVi(0);
    setVt(0);
    points(await api.kids.award('video', id));
    sheet(<DoneSheet />);
  };
  const next = () => {
    if (!v) return;
    setVt(0);
    if (vi < v.scenes.length - 1) setVi(vi + 1);
    else void end();
  };

  useEffect(() => {
    if (!play || !v) return;
    const h = setInterval(() => setVt((x) => x + 1), 1000);
    return () => clearInterval(h);
  }, [play, v]);
  useEffect(() => {
    if (vt >= SCENE_S) next();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vt]);

  if (!v) return <Page><Hdr title="" /></Page>;
  const [sc, cap] = v.scenes[vi];
  return (
    <Page>
      <Hdr title={v.title} />
      <View style={{ marginHorizontal: 16, borderRadius: 22, overflow: 'hidden', backgroundColor: '#0e3626', aspectRatio: 16 / 10 }}>
        <Scene k={sc} width="100%" height="100%" />
      </View>
      <Prog p={(vi + vt / SCENE_S) / v.scenes.length} />
      <View accessibilityLiveRegion="polite" style={{ marginHorizontal: 16, marginTop: 10, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, minHeight: 70 }}>
        <Text style={[body(15), { color: t.ink }]}>{cap}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginHorizontal: 16, marginTop: 12 }}>
        <View style={{ flex: 1 }}>
          <Button block variant={play ? 'soft' : 'pri'} icon={play ? 'pause' : 'play'} title={play ? 'Pausa' : 'Reproducir'} onPress={() => setPlay(!play)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button block variant="soft" title="Siguiente escena" onPress={next} />
        </View>
      </View>
      <Mute center style={{ marginTop: 8 }}>{`Escena ${vi + 1} de ${v.scenes.length}`}</Mute>
    </Page>
  );
}
