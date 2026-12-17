
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AUDIENCE_LABEL, KIDS_CHANNEL_NAME, KIDS_GAME_NAME, type KidsHome, type KidsMode } from '@condominio360/shared';
import { api } from '../../src/api';
import { Note, Scene, WASTE, useChip } from '../../src/green';
import { ConsentForm } from '../../src/kids';
import { Icon, type IconName } from '../../src/Icon';
import { Box, Duo, H3, Hdr, Mute, Page } from '../../src/kit';
import { body, heading, tint, useTheme } from '../../src/theme';



const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const HERO = `<svg viewBox="0 0 392 210" preserveAspectRatio="xMidYMax slice"><rect width="392" height="210" fill="#f5a623"/><circle cx="330" cy="40" r="60" fill="#ffd36b"/><path d="M0 170 Q100 140 200 162 T392 150 V210 H0Z" fill="#43a96a"/>${range(8)
  .map((i) => `<circle cx="${40 + i * 46}" cy="${170 - (i % 2) * 10}" r="${12 + (i % 3) * 4}" fill="${['#e0559a', '#f5c142', '#36d4e7', '#9b59b6'][i % 4]}" opacity=".85"/>`)
  .join('')}</svg>`;

function Gate() {
  return (
    <Page>
      <Hdr title="Rincón de los velatacuses" />
      <Box style={{ shadowOpacity: 0, elevation: 0 }}>
        <Text style={[heading(17, 800)]}>Registrá a tus velatacuses</Text>
        <Mute style={{ marginTop: 4, marginBottom: 12 }}>Los velatacuses usan el perfil familiar del adulto responsable. Hace falta tu consentimiento pa’ que entren al rincón y adopten un árbol.</Mute>
        <ConsentForm />
      </Box>
    </Page>
  );
}

function GameCard({ bg, icon, title, sub, onPress }: { bg: string; icon: IconName; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flex: 1, minHeight: 132, borderRadius: 22, padding: 14, backgroundColor: bg, justifyContent: 'space-between', overflow: 'hidden' }}>
      <View style={{ position: 'absolute', right: -10, top: -6, opacity: 0.3 }}>
        <Icon name={icon} size={90} color="#fff" strokeWidth={1.6} />
      </View>
      <Text style={[heading(16, 800, 0), { color: '#fff', lineHeight: 18 }]}>{title}</Text>
      <Text style={[body(12), { color: '#fff', opacity: 0.92 }]}>{sub}</Text>
    </Pressable>
  );
}

/** Rincón de los velatacuses (prototipo `P.velatacuses`). */
export default function Velatacuses() {
  const t = useTheme();
  const chip = useChip();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const kids = useQuery({ queryKey: ['kids', 'profiles'], queryFn: () => api.kids.profiles() });
  const home = useQuery({ queryKey: ['kids', 'home'], queryFn: () => api.kids.home(), enabled: !!kids.data?.length });
  const mode = useMutation({
    mutationFn: (m: KidsMode) => api.kids.setMode(m),
    onMutate: (m) => qc.setQueryData<KidsHome>(['kids', 'home'], (h) => (h ? { ...h, mode: m } : h)),
  });
  if (kids.data && kids.data.length === 0) return <Gate />;
  const h = home.data;
  if (!h) return <Page flush>{null}</Page>;
  const m = h.mode;
  const vids = h.videos.filter((v) => v.audience === m);
  const quizN = h.quiz.filter((q) => q.audience === m).length;
  return (
    <Page flush>
      <View style={{ height: 210 + insets.top, overflow: 'hidden', borderBottomLeftRadius: 30, borderBottomRightRadius: 30 }}>
        <View style={{ position: 'absolute', inset: 0 }}>
          <SvgXml xml={HERO} width="100%" height="100%" preserveAspectRatio="xMidYMax slice" />
        </View>
        <View style={{ position: 'absolute', left: 20, right: 16, top: insets.top + 24 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={() => router.back()} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#ffffff44', alignItems: 'center', justifyContent: 'center', marginBottom: 8 }}>
            <Icon name="back" size={22} color="#fff" />
          </Pressable>
          <Text style={[heading(28), { color: '#fff', textShadowColor: '#0006', textShadowRadius: 10, textShadowOffset: { width: 0, height: 2 } }]}>Rincón de los velatacuses</Text>
          <View style={{ flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 6, backgroundColor: '#fff', borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, marginTop: 10 }}>
            <Icon name="star" size={18} color="#b88300" fill="#f5c142" strokeWidth={1.5} />
            <Text style={[body(14, 700), { color: '#0e3626', fontWeight: '800' }]}>{`${h.points} puntos de guardián`}</Text>
          </View>
        </View>
      </View>

      <View style={{ marginHorizontal: 16, marginTop: 14 }}>
        <Duo
          value={m}
          onChange={(k) => mode.mutate(k)}
          options={[
            { key: 'changuito', label: AUDIENCE_LABEL.changuito },
            { key: 'joven', label: AUDIENCE_LABEL.joven },
          ]}
        />
      </View>

      <H3 style={{ marginTop: 22, marginBottom: 10, marginHorizontal: 20 }}>Videos</H3>
      <View style={{ gap: 10, marginHorizontal: 16 }}>
        {vids.map((v) => (
          <Pressable
            key={v.id}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/(resident)/video', params: { id: v.id } })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 14 }}
          >
            <View style={{ width: 96, height: 62, borderRadius: 14, overflow: 'hidden' }}>
              <Scene k={v.scenes[0]?.[0] ?? 'plaza'} width={96} height={62} />
              <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#ffffffdd', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="play" size={14} color="#0e3626" fill="#0e3626" strokeWidth={0} />
                </View>
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[body(15, 600), { color: t.ink }]}>{v.title}</Text>
              <Text style={[body(13), { color: t.mute }]}>{`Video animado · ${v.min}`}</Text>
            </View>
            {chip('ok', '+30')}
          </Pressable>
        ))}
      </View>

      <H3 style={{ marginTop: 22, marginBottom: 10, marginHorizontal: 20 }}>Juegos</H3>
      <View style={{ gap: 10, marginHorizontal: 16 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <GameCard bg="#cf3d84" icon="star" title={m === 'joven' ? 'Reto ciudadano' : '¿Qué harías vos?'} sub={`${quizN} preguntas · +10 por acierto`} onPress={() => router.push('/(resident)/quiz')} />
          <GameCard bg="#1d5bc9" icon="box" title="Separá la basura" sub={`${WASTE.length} objetos · +5 por acierto`} onPress={() => router.push('/(resident)/waste')} />
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <GameCard bg="#18764a" icon="leaf" title="Memoria del monte" sub="Árboles y animales del oriente" onPress={() => router.push('/(resident)/mem')} />
          <GameCard bg="#b88300" icon="tree" title="Mi árbol adoptado" sub="Regalo, medilo y ganá puntos" onPress={() => router.push('/(resident)/verde')} />
        </View>
        {/* Fase 13 (extensión aprobada): juego de principios y canal de videos curados. */}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <GameCard
            bg="#0b7a96"
            icon="leaf"
            title={KIDS_GAME_NAME}
            sub={`${h.principles.length} estaciones · +10 por acierto`}
            onPress={() => router.push('/(resident)/principios')}
          />
          <GameCard
            bg="#5b3fa0"
            icon="play"
            title={KIDS_CHANNEL_NAME}
            sub={`${h.channel.filter((v) => v.audience === m).length} videos elegidos pa’ vos`}
            onPress={() => router.push('/(resident)/canal')}
          />
        </View>
      </View>

      <H3 style={{ marginTop: 22, marginBottom: 10, marginHorizontal: 20 }}>Normas pa’ velatacuses</H3>
      <View style={{ gap: 10, marginHorizontal: 16 }}>
        {h.rules.map((r) => (
          <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 20, padding: 12 }}>
            <Scene k={r.scene} width={62} height={62} radius={16} />
            <Text style={[body(15, 700), { color: t.ink, flex: 1 }]}>{r.title}</Text>
          </View>
        ))}
      </View>

      <H3 style={{ marginTop: 22, marginBottom: 10, marginHorizontal: 20 }}>Mis insignias</H3>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginHorizontal: 16 }}>
        {h.badgeCatalog.map((b) => {
          const on = h.badges.includes(b.name);
          return (
            <View key={b.name} style={{ borderRadius: 999, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: on ? tint(t.sun, 20) : t.soft }}>
              <Text style={[body(13, 700), { color: on ? t.waitInk : t.ink }]}>{`${on ? '★' : '☆'} ${b.name}`}</Text>
            </View>
          );
        })}
      </View>
      <Note>Contenido educativo de ejemplo. Los velatacuses usan el perfil familiar del adulto responsable.</Note>
      <View style={{ height: 24 }} />
    </Page>
  );
}


