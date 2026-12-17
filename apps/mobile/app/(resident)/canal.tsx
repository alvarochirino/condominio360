/**
 * «La tele del velatacú» (fase 13, extensión aprobada): sólo videos que eligió la administración, filtrados
 * por la edad elegida en el rincón. Se reproducen con SafeVideoPlayer (sin acceso a otros videos).
 */
import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { AUDIENCE_LABEL, KIDS_CHANNEL_NAME, type KidsChannelVideo } from '@condominio360/shared';
import { api } from '../../src/api';
import { Note, Scene } from '../../src/green';
import { Icon } from '../../src/Icon';
import { Hdr, Mute, Page } from '../../src/kit';
import { SafeVideoPlayer } from '../../src/SafeVideoPlayer';
import { body, heading, useTheme } from '../../src/theme';

const dur = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function Thumb({ v, on, onPress }: { v: KidsChannelVideo; on: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Ver ${v.title}`}
      onPress={onPress}
      style={{ width: '48%', flexGrow: 1, backgroundColor: t.card, borderWidth: on ? 2 : 1, borderColor: on ? t.green : t.line, borderRadius: 18, overflow: 'hidden' }}
    >
      <View style={{ aspectRatio: 16 / 9, backgroundColor: '#0e3626' }}>
        {v.thumbUrl ? <Image source={{ uri: v.thumbUrl }} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessibilityIgnoresInvertColors /> : <Scene k="plaza" width="100%" height="100%" />}
        <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: '#ffffffdd', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="play" size={15} color="#0e3626" fill="#0e3626" strokeWidth={0} />
          </View>
        </View>
        <View style={{ position: 'absolute', right: 6, bottom: 6, backgroundColor: '#000000aa', borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 }}>
          <Text style={[body(11, 700), { color: '#fff' }]}>{dur(v.durationSec)}</Text>
        </View>
      </View>
      <Text style={[body(13, 700), { color: t.ink, padding: 10 }]} numberOfLines={2}>{v.title}</Text>
    </Pressable>
  );
}

export default function Canal() {
  const t = useTheme();
  const home = useQuery({ queryKey: ['kids', 'home'], queryFn: () => api.kids.home() });
  const [sel, setSel] = useState<string | null>(null);
  const h = home.data;
  const list = h ? h.channel.filter((v) => v.audience === h.mode) : [];
  const cur = list.find((v) => v.id === sel) ?? list[0];
  return (
    <Page>
      <Hdr title={KIDS_CHANNEL_NAME} />
      {h && (
        <Mute style={{ marginHorizontal: 20, marginBottom: 10 }}>{`Videos elegidos por la administración pa’ ${AUDIENCE_LABEL[h.mode].toLowerCase()}`}</Mute>
      )}
      {cur && (
        <View style={{ marginHorizontal: 16 }}>
          <SafeVideoPlayer video={cur} />
          <Text style={[heading(18), { color: t.ink, marginTop: 12 }]}>{cur.title}</Text>
        </View>
      )}
      {list.length > 1 && (
        <>
          <Text style={[heading(17), { color: t.ink, marginHorizontal: 20, marginTop: 20, marginBottom: 10 }]}>Más del canal</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginHorizontal: 16 }}>
            {list.map((v) => (
              <Thumb key={v.id} v={v} on={v.id === cur?.id} onPress={() => setSel(v.id)} />
            ))}
          </View>
        </>
      )}
      {h && !list.length && <Mute style={{ marginHorizontal: 20 }}>Todavía no hay videos pa’ esta edad. ¡Pronto llegan!</Mute>}
      <Note>Sólo se ven los videos de esta lista: no hay buscador ni sugerencias de otros canales.</Note>
      <View style={{ height: 24 }} />
    </Page>
  );
}
