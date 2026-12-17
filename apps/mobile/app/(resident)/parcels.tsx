import { useEffect, useRef, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SvgXml } from 'react-native-svg';
import type { AccessPass, Parcel } from '@condominio360/shared';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { Pick, SheetTitle } from '../../src/community';
import { dateLaPaz, laPaz, timeLaPaz } from '../../src/format';
import { Hdr, Ico, Item, Mute, Page, Pill, QrBox } from '../../src/kit';
import { useSheet } from '../../src/pay';
import { body, heading, tint, useTheme } from '../../src/theme';
import { Button, ErrorText, Field, useToast } from '../../src/ui';

/** Foto de recepción simulada (hoja `pkg`). */
const BOX_SVG =
  '<svg viewBox="0 0 320 140"><rect width="320" height="140" fill="#e9e4d8"/><rect x="110" y="40" width="110" height="74" fill="#c9a46b"/><path d="M110 40 l20 -16 h110 l-20 16z" fill="#dcb87e"/><path d="M220 40 l20 -16 v74 l-20 16z" fill="#a9874f"/><rect x="128" y="70" width="40" height="22" fill="#fff"/></svg>';

const when = (iso: string) => {
  const d = dateLaPaz(iso);
  const today = laPaz().date;
  return d === today ? timeLaPaz(iso) : `${d === dateLaPaz(new Date(Date.now() - 86_400_000).toISOString()) ? 'ayer' : d.slice(8) + '/' + d.slice(5, 7)} ${timeLaPaz(iso)}`;
};

/** Hoja `pkg`: foto de recepción, QR y código de retiro. */
function PkgSheet({ p }: { p: Parcel }) {
  const t = useTheme();
  const qc = useQueryClient();
  const toast = useToast();
  const { closeSheet } = useSheet();
  const ok = useMutation({
    mutationFn: () => api.parcels.pickup(p.id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['parcels'] });
      closeSheet();
      toast('Retiro confirmado.', 'check');
    },
  });
  return (
    <View>
      <SheetTitle>{p.status === 'RECEIVED' ? 'Retirar paquete' : 'Paquete entregado'}</SheetTitle>
      <Mute>{[p.carrier, p.description, `llegó ${when(p.receivedAt)}`].filter(Boolean).join(' · ')}</Mute>
      <View style={{ borderRadius: 16, overflow: 'hidden', marginVertical: 10, aspectRatio: p.photoUrl ? 4 / 3 : 320 / 140, backgroundColor: t.line }}>
        {p.photoUrl ? (
          <Image source={{ uri: p.photoUrl }} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessibilityLabel="Foto que sacó portería al recibir el paquete" />
        ) : (
          <SvgXml xml={BOX_SVG} width="100%" height="100%" accessibilityLabel="Foto de recepción simulada" />
        )}
      </View>
      {!!p.receivedByName && <Mute>{`Lo recibió ${p.receivedByName} en portería`}</Mute>}
      {p.status === 'RECEIVED' && !!p.pickupCode && (
        <>
          <QrBox value={p.pickupCode} />
          <Text style={[heading(18, 800), { textAlign: 'center' }]}>{p.pickupCode}</Text>
        </>
      )}
      {p.status === 'RECEIVED' ? (
        <>
          <Mute center>Mostrá este código en portería.</Mute>
          {ok.error ? <ErrorText error={ok.error} /> : null}
          <View style={{ marginTop: 12 }}>
            <Button block title="Simular retiro en portería" loading={ok.isPending} onPress={() => ok.mutate()} />
          </View>
        </>
      ) : (
        <Mute>{`Entregado${p.deliveredTo ? ' a ' + p.deliveredTo : ''}${p.deliveredAt ? ' · ' + when(p.deliveredAt) : ''}`}</Mute>
      )}
    </View>
  );
}

/** Hoja `deliv` → `delivok`: pase DELIVERY con QR. */
function DeliverySheet() {
  const qc = useQueryClient();
  const toast = useToast();
  const { sheet, closeSheet } = useSheet();
  const [n, setN] = useState('');
  const [w, setW] = useState<'porteria' | 'puerta'>('porteria');
  const [v, setV] = useState<'1 hora' | '2 horas' | '4 horas'>('2 horas');
  const gen = useMutation({
    mutationFn: () => {
      const from = new Date();
      return api.access.createPass({ kind: 'DELIVERY', visitorName: n.trim(), validFrom: from.toISOString(), validUntil: new Date(from.getTime() + parseInt(v, 10) * 3_600_000).toISOString(), maxUses: 1, deliveryMode: w });
    },
    onSuccess: (p: AccessPass) => {
      void qc.invalidateQueries({ queryKey: ['passes'] });
      sheet(
        <View>
          <SheetTitle>Delivery autorizado</SheetTitle>
          <Mute>{`${p.visitorName} · vigencia ${v}`}</Mute>
          <QrBox value={p.code} />
          <Text style={[heading(18, 800), { textAlign: 'center' }]}>{p.code}</Text>
          <Mute center style={{ marginTop: 6 }}>Pasale el código al repartidor; portería ya sabe.</Mute>
          <View style={{ marginTop: 12 }}>
            <Button block title="Listo" onPress={closeSheet} />
          </View>
        </View>,
      );
    },
  });
  return (
    <View>
      <SheetTitle>Autorizar delivery</SheetTitle>
      <View style={{ gap: 12, marginTop: 12 }}>
        <Field label="Comercio o aplicación" value={n} onChangeText={setN} placeholder="Ej. Salteñería del barrio" />
        <Pick label="Entrega" value={w} options={[{ key: 'porteria', label: 'Dejar en portería' }, { key: 'puerta', label: 'Que entre hasta mi casa' }]} onChange={setW} />
        <Pick label="Vigencia" value={v} options={['1 hora', '2 horas', '4 horas'] as const} onChange={setV} />
        {gen.error ? <ErrorText error={gen.error} /> : null}
        <Button block title="Generar autorización" loading={gen.isPending} onPress={() => (n.trim().length >= 2 ? gen.mutate() : toast('Poné el nombre del comercio.', 'alert'))} />
      </View>
    </View>
  );
}

/** Paquetes y delivery (prototipo `P.paquetes`). */
export default function Parcels() {
  const t = useTheme();
  const { sheet } = useSheet();
  const { membership } = useAuth();
  const parcels = useQuery({ queryKey: ['parcels', 'mine'], queryFn: () => api.parcels.list({ mine: true }) });
  // Desde el aviso push (`?open=<id>`): abre la hoja de ese paquete una sola vez.
  const { open } = useLocalSearchParams<{ open?: string }>();
  const opened = useRef<string | null>(null);
  useEffect(() => {
    const p = open && opened.current !== open ? parcels.data?.find((x) => x.id === open) : undefined;
    if (!p) return;
    opened.current = open!;
    sheet(<PkgSheet p={p} />);
  }, [open, parcels.data, sheet]);
  const passes = useQuery({ queryKey: ['passes', 'mine'], queryFn: () => api.access.passes({ mine: true }) });
  const unit = membership?.units[0]?.code ?? '';
  const deliveries = (passes.data ?? []).filter((p) => p.kind === 'DELIVERY' && p.status === 'ACTIVE' && new Date(p.validUntil) > new Date());
  const rows = [
    ...deliveries.map((p) => ({ key: p.id, at: p.validFrom, el: <Item key={p.id} lead={<Ico icon="box" color={t.mute} />} title={`Delivery · ${p.visitorName}`} sub={`hoy ${timeLaPaz(p.validFrom)} · ${p.deliveryMode === 'puerta' ? `Ingreso hasta ${unit}` : 'Se deja en portería'}`} end={<Pill label="Autorizado" bg={tint(t.cyan, 15)} color={t.cyan} />} /> })),
    ...(parcels.data ?? []).map((p) => ({
      key: p.id,
      at: p.receivedAt,
      el: (
        <Item
          key={p.id}
          lead={p.photoUrl ? <Image source={{ uri: p.photoUrl }} style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: t.line }} accessibilityLabel="Foto del paquete" /> : <Ico icon="box" color={p.status === 'RECEIVED' ? t.sun : t.mute} />}
          title={p.carrier ? `${p.description} · ${p.carrier}` : p.description}
          sub={`${when(p.receivedAt)} · Portería${p.receivedByName ? ' · ' + p.receivedByName : ''}`}
          onPress={p.photoUrl ? () => sheet(<PkgSheet p={p} />) : undefined}
          end={p.status === 'RECEIVED' ? <Button small title="Retirar" onPress={() => sheet(<PkgSheet p={p} />)} /> : <Pill label="Entregado" bg={tint(t.green, 15)} color={t.green} />}
        />
      ),
    })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));
  return (
    <Page>
      <Hdr title="Paquetes y delivery" />
      <View style={{ marginHorizontal: 16 }}>
        <Button block title="Autorizar un delivery" onPress={() => sheet(<DeliverySheet />)} />
      </View>
      <View style={{ gap: 10, marginHorizontal: 16, marginTop: 12 }}>{rows.map((r) => r.el)}</View>
      <Text style={[body(12), { color: t.mute, marginHorizontal: 20, marginTop: 12 }]}>Portería saca foto de cada paquete al recibirlo. Mostrá tu código en la caseta pa’ retirarlo.</Text>
      <View style={{ height: 24 }} />
    </Page>
  );
}
