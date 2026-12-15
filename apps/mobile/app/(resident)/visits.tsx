import { useState } from 'react';
import { Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import type { AccessPass } from '@condominio360/shared';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { Pick, SheetTitle } from '../../src/community';
import { dateLaPaz, laPaz, timeLaPaz } from '../../src/format';
import { Hdr, Ico, Item, Mute, Page, Pill, QrBox } from '../../src/kit';
import { useSheet } from '../../src/pay';
import { heading, tint, useTheme } from '../../src/theme';
import { Button, ErrorText, Field, useToast } from '../../src/ui';

const hours = (p: AccessPass) => Math.round((new Date(p.validUntil).getTime() - new Date(p.validFrom).getTime()) / 3_600_000);
const whenTxt = (p: AccessPass) => `${dateLaPaz(p.validFrom) === laPaz().date ? 'Hoy' : 'Mañana'} ${timeLaPaz(p.validFrom)}`;
const ST: Record<string, string> = { ACTIVE: 'Autorizada', USED: 'Ingresó', EXPIRED: 'Vencida', REVOKED: 'Anulada' };

/** Hoja `vqr`: QR del pase y «Copiar pa’ compartir». */
function PassQr({ p }: { p: AccessPass }) {
  const toast = useToast();
  const { closeSheet } = useSheet();
  const { membership } = useAuth();
  return (
    <View>
      <SheetTitle>{p.visitorName}</SheetTitle>
      <Mute>{`Visita · ${whenTxt(p)} · vigencia ${hours(p)} h`}</Mute>
      <QrBox value={p.code} />
      <Text style={[heading(18, 800), { textAlign: 'center' }]}>{p.code}</Text>
      <View style={{ marginTop: 12 }}>
        <Button
          block
          title="Copiar pa’ compartir"
          onPress={() =>
            void Clipboard.setStringAsync(`Tu ingreso a ${membership?.condominiumName ?? ''} (casa ${membership?.units[0]?.code ?? ''}) está autorizado. Código: ${p.code}`).then(() => toast('Copiado.', 'check'))
          }
        />
      </View>
      <View style={{ marginTop: 8 }}>
        <Button block variant="soft" title="Cerrar" onPress={closeSheet} />
      </View>
    </View>
  );
}

/** Hoja `visit` → `visitok`. */
function VisitSheet() {
  const qc = useQueryClient();
  const toast = useToast();
  const { sheet } = useSheet();
  const [n, setN] = useState('');
  const [plate, setPlate] = useState('');
  const [w, setW] = useState<'Hoy' | 'Mañana'>('Hoy');
  const [v, setV] = useState<'2 h' | '6 h' | '24 h'>('6 h');
  const gen = useMutation({
    mutationFn: () => {
      const now = new Date();
      const from = w === 'Hoy' ? now : new Date(`${new Date(now.getTime() - 4 * 3_600_000 + 86_400_000).toISOString().slice(0, 10)}T00:00:00-04:00`);
      return api.access.createPass({ kind: 'VISIT', visitorName: n.trim(), vehiclePlate: plate.trim() || undefined, validFrom: from.toISOString(), validUntil: new Date(from.getTime() + parseInt(v, 10) * 3_600_000).toISOString(), maxUses: 1 });
    },
    onSuccess: (p) => {
      void qc.invalidateQueries({ queryKey: ['passes'] });
      sheet(<PassQr p={p} />);
    },
  });
  return (
    <View>
      <SheetTitle>Autorizar visita</SheetTitle>
      <View style={{ gap: 12, marginTop: 12 }}>
        <Field label="Nombre" value={n} onChangeText={setN} placeholder="Nombre y apellido" />
        <Field label="Placa (opcional)" value={plate} onChangeText={(x) => setPlate(x.toUpperCase())} placeholder="1234ABC" autoCapitalize="characters" />
        <Pick label="Cuándo" value={w} options={['Hoy', 'Mañana'] as const} onChange={setW} />
        <Pick label="Vigencia" value={v} options={['2 h', '6 h', '24 h'] as const} onChange={setV} />
        {gen.error ? <ErrorText error={gen.error} /> : null}
        <Button block title="Generar código QR" loading={gen.isPending} onPress={() => (n.trim().length >= 2 ? gen.mutate() : toast('Poné el nombre de tu visita.', 'alert'))} />
      </View>
    </View>
  );
}

/** Visitas (prototipo `P.visitas`). */
export default function Visits() {
  const t = useTheme();
  const { sheet } = useSheet();
  const passes = useQuery({ queryKey: ['passes', 'mine'], queryFn: () => api.access.passes({ mine: true }) });
  const list = (passes.data ?? []).filter((p) => p.kind === 'VISIT' && !p.visitorName.startsWith('Invitados ·'));
  return (
    <Page>
      <Hdr title="Visitas" />
      <View style={{ marginHorizontal: 16 }}>
        <Button block title="Autorizar una visita" onPress={() => sheet(<VisitSheet />)} />
      </View>
      <View style={{ gap: 10, marginHorizontal: 16, marginTop: 12 }}>
        {list.map((p) => (
          <Item
            key={p.id}
            lead={<Ico icon="qr" color={t.cyan} />}
            title={p.visitorName}
            sub={`Visita · ${whenTxt(p)} · vigencia ${hours(p)} h`}
            end={<Pill label={ST[p.status] ?? p.status} bg={tint(t.cyan, 15)} color={t.cyan} />}
            onPress={() => sheet(<PassQr p={p} />)}
          />
        ))}
      </View>
      <View style={{ height: 24 }} />
    </Page>
  );
}
