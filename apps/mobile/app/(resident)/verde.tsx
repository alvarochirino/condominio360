import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { SvgXml } from 'react-native-svg';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../src/api';
import { fmt, laPaz } from '../../src/format';
import { Note, treeArt, useChip } from '../../src/green';
import { Icon } from '../../src/Icon';
import { EcoResidente } from '../../src/eco';
import { Box, Duo, Hdr, H3, Page } from '../../src/kit';
import { body, heading, useTheme } from '../../src/theme';

const MLAB = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const daysSince = (iso: string | null) => (iso ? Math.round((Date.parse(laPaz().date) - Date.parse(laPaz(new Date(iso)).date)) / 86_400_000) : 99);

type Tab = 'verde' | 'eco';

/**
 * Verde (fase 12): arriba el selector «Verde Toborochi | EcoResidente». La pestaña se puede abrir con
 * `?tab=eco` desde avisos e Inicio. Verde Toborochi es el prototipo `P.verde` sin cambios.
 */
export default function Verde() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const [v, setV] = useState<Tab>(tab === 'eco' ? 'eco' : 'verde');
  useEffect(() => {
    if (tab === 'eco' || tab === 'verde') setV(tab);
  }, [tab]);
  return (
    <Page>
      <Hdr title={v === 'eco' ? 'EcoResidente' : 'Verde Toborochi'} />
      <View style={{ marginHorizontal: 16, marginBottom: 14 }}>
        <Duo
          value={v}
          onChange={setV}
          options={[
            { key: 'verde', label: 'Verde Toborochi', icon: 'tree' },
            { key: 'eco', label: 'EcoResidente', icon: 'leaf' },
          ]}
        />
      </View>
      {v === 'eco' ? <EcoResidente /> : <VerdeToborochi onEco={() => setV('eco')} />}
      <View style={{ height: 24 }} />
    </Page>
  );
}

/** Verde Toborochi (prototipo `P.verde`). */
function VerdeToborochi({ onEco }: { onEco: () => void }) {
  const t = useTheme();
  const chip = useChip();
  const q = useQuery({ queryKey: ['green'], queryFn: () => api.green.summary() });
  const g = q.data;
  if (!g) return null;
  const tons = g.captureKgYear / 1000;
  const sol = g.solarAvoidedKg / 1000;
  const mx = Math.max(1, ...g.byArea.map((a) => a.kg));
  const mm = Math.max(1, ...g.monthly.map((m) => m.treesKg + m.solarKg));
  const color = (key: string) => g.species.find((s) => s.key === key)?.color ?? t.green;
  const panel = { flex: 1, backgroundColor: '#ffffff1f', borderRadius: 16, padding: 10 } as const;
  return (
    <>
      <LinearGradient colors={['#0e3626', '#18764a']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={{ borderRadius: 24, padding: 18, marginHorizontal: 16, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', right: -20, bottom: -20, opacity: 0.25 }}>
          <Icon name="leaf" size={150} color="#fff" strokeWidth={1.2} />
        </View>
        <Text style={[body(13), { color: '#fff', opacity: 0.9, lineHeight: 20 }]}>Captura estimada de los árboles</Text>
        <Text style={[heading(40, 800), { color: '#fff', lineHeight: 52 }]}>{`${fmt(tons, 1)} t CO₂/año`}</Text>
        <Text style={[body(13), { color: '#fff', opacity: 0.9, lineHeight: 20 }]}>{`${g.treeCount} árboles en áreas comunes · ${g.species.length} especies nativas`}</Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
          <View style={panel}>
            <Text style={[body(12), { color: '#fff', opacity: 0.9, lineHeight: 20 }]}>{`Evitado por el techo solar en ${g.year}`}</Text>
            <Text style={[heading(20, 800), { color: '#fff', lineHeight: 26 }]}>{`${fmt(sol, 1)} t CO₂`}</Text>
          </View>
          <View style={panel}>
            <Text style={[body(12), { color: '#fff', opacity: 0.9, lineHeight: 20 }]}>Equivale a</Text>
            <Text style={[heading(20, 800), { color: '#fff', lineHeight: 26 }]}>{`${fmt((tons + sol) / 2.3, 0)} autos`}</Text>
            <Text style={[body(11), { color: '#fff', opacity: 0.85 }]}>un año sin circular, aprox.</Text>
          </View>
        </View>
      </LinearGradient>

      {/* Aporte de EcoResidente (fase 12), aparte de árboles y solar. */}
      <Pressable accessibilityRole="button" onPress={onEco} style={{ marginHorizontal: 16, marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 20, padding: 14 }}>
        <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="leaf" size={23} color={t.green} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[body(15, 700), { color: t.ink }]}>{`EcoResidente: ${fmt(g.ecoKgYear / 1000, 2)} t CO₂e en ${g.year}`}</Text>
          <Text style={[body(13), { color: t.mute }]}>{g.ecoParticipants ? `Acciones de ${g.ecoParticipants} vecino${g.ecoParticipants > 1 ? 's' : ''}, estimado aparte de árboles y solar` : 'Registrá tus acciones sostenibles y sumá al condominio'}</Text>
        </View>
        <Text style={[body(15), { color: t.mute }]}>›</Text>
      </Pressable>

      <H3 style={{ marginTop: 22, marginBottom: 10, marginHorizontal: 20 }}>Por área común</H3>
      <Box style={{ gap: 9, paddingVertical: 18, shadowOpacity: 0, elevation: 0 }}>
        {g.byArea.map((a) => (
          <View key={a.area} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={[body(13), { color: t.ink, width: 112, lineHeight: 19 }]}>{a.area}</Text>
            <View style={{ flex: 1, height: 14, backgroundColor: t.soft, borderRadius: 7, overflow: 'hidden' }}>
              <View style={{ width: `${(a.kg / mx) * 100}%`, height: '100%', backgroundColor: t.green }} />
            </View>
            <Text style={[body(13), { color: t.ink, fontVariant: ['tabular-nums'] }]}>{`${fmt(a.kg, 0)} kg`}</Text>
          </View>
        ))}
      </Box>

      {g.monthly.length > 0 && (
        <>
          <H3 style={{ marginTop: 22, marginBottom: 10, marginHorizontal: 20 }}>{`Mes a mes · ${g.year}`}</H3>
          <Box style={{ shadowOpacity: 0, elevation: 0 }}>
            <View style={{ flexDirection: 'row', gap: 5, alignItems: 'flex-end', height: 130, marginTop: 8 }}>
              {g.monthly.map((m) => (
                <View key={m.month} style={{ flex: 1, height: '100%', flexDirection: 'column-reverse', gap: 2 }}>
                  <View style={{ height: `${(m.treesKg / mm) * 100}%`, backgroundColor: t.green, borderTopLeftRadius: 4, borderTopRightRadius: 4, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 }} />
                  <View style={{ height: `${(m.solarKg / mm) * 100}%`, backgroundColor: t.sun, borderTopLeftRadius: 4, borderTopRightRadius: 4, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 }} />
                </View>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 5, marginTop: 4 }}>
              {g.monthly.map((m) => (
                <Text key={m.month} style={[body(11), { flex: 1, color: t.mute, textAlign: 'center' }]}>{MLAB[m.month - 1]}</Text>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 14, marginTop: 8, alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>{chip('ok', '■')}<Text style={[body(12), { color: t.mute }]}>Árboles</Text></View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>{chip('wait', '■')}<Text style={[body(12), { color: t.mute }]}>Solar evitado</Text></View>
            </View>
          </Box>
        </>
      )}

      <H3 style={{ marginTop: 22, marginBottom: 10, marginHorizontal: 20 }}>Adoptá un árbol con tus velatacuses</H3>
      <View style={{ gap: 10, marginHorizontal: 16 }}>
        {g.trees.map((tr) => {
          const th = Math.min(1, daysSince(tr.lastWateredAt) / 5);
          const h = tr.heightM ?? 0.5;
          return (
            <Pressable
              key={tr.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/(resident)/tree', params: { id: tr.id } })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 14 }}
            >
              <LinearGradient colors={['#e2f3e8', '#c2e4cd']} style={{ width: 72, height: 80, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end' }}>
                <SvgXml xml={treeArt(color(tr.speciesKey), h)} width={72} height={80} />
              </LinearGradient>
              <View style={{ flex: 1 }}>
                <Text style={[body(15, 600), { color: t.ink }]}>{`${tr.speciesName} · ${tr.code}`}</Text>
                <Text style={[body(13), { color: t.mute }]}>{`${tr.area}${tr.heightM != null ? ` · ${fmt(tr.heightM, 2)} m` : ''}`}</Text>
                <Text style={[body(13), { color: t.mute }]}>{tr.kidName ? `Lo cuida ${tr.kidName}` : 'Esperando guardián'}</Text>
                <View style={{ height: 8, borderRadius: 5, backgroundColor: t.soft, overflow: 'hidden', marginTop: 6 }}>
                  <View style={{ height: '100%', borderRadius: 5, width: `${Math.max(8, (1 - th) * 100)}%`, backgroundColor: th > 0.6 ? t.red : th > 0.3 ? t.sun : t.cyan }} />
                </View>
              </View>
              {tr.kidName ? chip('ok', 'Adoptado') : chip('pink', 'Adoptar')}
            </Pressable>
          );
        })}
      </View>

      <Box style={{ marginTop: 14, shadowOpacity: 0, elevation: 0 }}>
        <Text style={[body(15, 700), { color: t.ink }]}>Especies del condominio</Text>
        <View style={{ gap: 6, marginTop: 8 }}>
          {g.species.map((s) => (
            <View key={s.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: s.color, marginRight: 6 }} />
                <Text style={[body(13), { color: t.ink, flex: 1 }]}>
                  {s.name} <Text style={{ fontStyle: 'italic', color: t.mute }}>{s.scientific}</Text>
                </Text>
              </View>
              <Text style={[body(13), { color: t.ink, fontVariant: ['tabular-nums'] }]}>{`${fmt(s.kgPerYear, 0)} kg/año`}</Text>
            </View>
          ))}
        </View>
      </Box>
      <Note>{`Estimación con factores ilustrativos por especie y árbol adulto; los árboles jóvenes se cuentan a 5 kg/año. Debe calibrarse con un inventario forestal (diámetro, altura y ecuaciones alométricas). Es un registro de gestión ambiental: no constituye créditos de carbono verificados. El factor de la red (${g.emissionFactor} kg CO₂/kWh) es un valor de ejemplo.`}</Note>
    </>
  );
}
