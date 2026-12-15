import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { SvgXml } from 'react-native-svg';
import { api } from '../../src/api';
import { camScene, Live, useClock } from '../../src/community';
import { Hdr, Page } from '../../src/kit';
import { body, useTheme } from '../../src/theme';

const shadow = { textShadowColor: '#000c', textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } };

/** Cámaras (prototipo `P.camaras`): proveedor simulado. */
export default function Cameras() {
  const t = useTheme();
  const router = useRouter();
  const ts = useClock();
  const cams = useQuery({ queryKey: ['cameras'], queryFn: api.security.cameras });
  return (
    <Page>
      <Hdr title="Cámaras" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginHorizontal: 16 }}>
        {(cams.data ?? []).map((c, i) => (
          <Pressable
            key={c.key}
            accessibilityRole="button"
            accessibilityLabel={`Ver ${c.name}`}
            onPress={() => router.push({ pathname: '/(resident)/cam', params: { key: c.key } })}
            style={{ width: i === 0 ? '100%' : '48.3%', aspectRatio: i === 0 ? 16 / 9 : 16 / 11, borderRadius: 18, overflow: 'hidden', backgroundColor: '#11201a' }}
          >
            <SvgXml xml={camScene(c.key)} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" />
            <Live />
            <View style={{ position: 'absolute', left: 10, right: 10, bottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 6 }}>
              <View style={{ flex: 1 }}>
                <Text style={[body(13, 700), { color: '#fff' }, shadow]}>{c.name}</Text>
                <Text style={[body(12), { color: '#fff' }, shadow]}>{c.zone}</Text>
              </View>
              <Text style={[body(12), { color: '#fff', fontVariant: ['tabular-nums'] }, shadow]}>{ts}</Text>
            </View>
          </Pressable>
        ))}
      </View>
      <Text style={[body(12), { color: t.mute, marginHorizontal: 20, marginTop: 12 }]}>
        Solo áreas comunes. Imágenes simuladas: en producción el video llega cifrado desde el grabador del condominio y cada visualización queda registrada.
      </Text>
      <View style={{ height: 24 }} />
    </Page>
  );
}
