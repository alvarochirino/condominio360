import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ServiceItem, ServiceRequest } from '@condominio360/shared';
import { api } from '../../src/api';
import { Pick, SheetTitle } from '../../src/community';
import { addD, bs, laPaz, shortD } from '../../src/format';
import type { IconName } from '../../src/Icon';
import { Hdr, Ico, Item, Mute, Page, Pill, Sec } from '../../src/kit';
import { useSheet } from '../../src/pay';
import { body, tint, useTheme } from '../../src/theme';
import { Button, ErrorText, Field, useToast } from '../../src/ui';

const HOURS = ['08:00', '10:00', '14:00', '16:00', '18:00'] as const;

/** Hoja `svc`: fecha, hora e indicaciones → `svcreq`. */
function RequestSheet({ s }: { s: ServiceItem }) {
  const t = useTheme();
  const qc = useQueryClient();
  const toast = useToast();
  const { closeSheet } = useSheet();
  const today = laPaz().date;
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addD(today, i));
  const [date, setDate] = useState(addD(today, 1));
  const [time, setTime] = useState<(typeof HOURS)[number]>('08:00');
  const [notes, setNotes] = useState('');
  const req = useMutation({
    mutationFn: () => api.services.request({ serviceId: s.id, date, time, notes: notes.trim() || undefined }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['service-requests'] });
      closeSheet();
      toast(`Pedido enviado a ${s.provider}.`, 'serv');
    },
  });
  return (
    <View>
      <SheetTitle>{s.name}</SheetTitle>
      <Mute>{`${s.provider} · ${s.priceCents ? `${bs(s.priceCents)} ${s.unitLabel}` : 'Precio según cotización'}`}</Mute>
      <View style={{ gap: 12, marginTop: 12 }}>
        <Pick label="Fecha" value={date} options={days.map((d) => ({ key: d, label: d === today ? 'Hoy' : shortD(d) }))} onChange={setDate} />
        <Pick label="Hora" value={time} options={HOURS} onChange={setTime} />
        <Field label="Indicaciones" value={notes} onChangeText={setNotes} placeholder="Ej. dejar en portería" multiline style={{ minHeight: 72, textAlignVertical: 'top' }} />
        {req.error ? <ErrorText error={req.error} /> : null}
        <Button block title={s.priceCents ? 'Pedir' : 'Pedir cotización'} loading={req.isPending} onPress={() => req.mutate()} />
        <Text style={[body(12), { color: t.mute }]}> </Text>
      </View>
    </View>
  );
}

/** Hoja `svcdone`: «¿Qué tal el servicio?» con estrellas → `rate`. */
function RateSheet({ r }: { r: ServiceRequest }) {
  const t = useTheme();
  const qc = useQueryClient();
  const toast = useToast();
  const { closeSheet } = useSheet();
  const [st, setSt] = useState(0);
  const rate = useMutation({
    mutationFn: () => api.services.rate(r.id, st),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['service-requests'] });
      void qc.invalidateQueries({ queryKey: ['statement'] });
      closeSheet();
      toast(`¡Gracias! ${r.priceCents ? `${bs(r.priceCents)} van a tu cuenta.` : ''}`, 'check');
    },
  });
  return (
    <View>
      <SheetTitle center>¿Qué tal el servicio?</SheetTitle>
      <Mute center>{`${r.serviceName} · ${r.provider}`}</Mute>
      <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
        {[1, 2, 3, 4, 5].map((i) => (
          <Pressable key={i} accessibilityLabel={`${i} estrellas`} onPress={() => setSt(i)} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 30, color: i <= st ? t.sun : t.line }}>★</Text>
          </Pressable>
        ))}
      </View>
      {rate.error ? <ErrorText error={rate.error} /> : null}
      <View style={{ marginTop: 12 }}>
        <Button block title={`Confirmar servicio${r.priceCents ? ' · ' + bs(r.priceCents) : ''}`} loading={rate.isPending} onPress={() => (st ? rate.mutate() : toast('Elegí las estrellas.', 'star'))} />
      </View>
    </View>
  );
}

/** Servicios pa’ tu casa (prototipo `P.servicios`). */
export default function Services() {
  const t = useTheme();
  const { sheet } = useSheet();
  const cat = useQuery({ queryKey: ['services'], queryFn: () => api.services.catalog() });
  const reqs = useQuery({ queryKey: ['service-requests'], queryFn: () => api.services.requests({ mine: true }), refetchInterval: 20_000 });
  const chip = (r: ServiceRequest) =>
    r.status === 'COMPLETADO' ? (
      <Pill label={r.rating ? `★ ${r.rating}` : 'Completado'} bg={tint(t.green, 15)} color={t.green} />
    ) : r.status === 'CONFIRMADO' ? (
      <Pill label="Confirmado" bg={tint(t.cyan, 15)} color={t.cyan} />
    ) : r.status === 'CANCELADO' ? (
      <Pill label="Cancelado" bg={tint(t.red, 15)} color={t.red} />
    ) : (
      <Pill label="Solicitado" bg={tint(t.sun, 20)} color={t.waitInk} />
    );
  return (
    <Page>
      <Hdr title="Servicios" />
      <View style={{ gap: 10, marginHorizontal: 16 }}>
        {(cat.data ?? []).map((s) => (
          <Item
            key={s.id}
            lead={<Ico icon={s.icon as IconName} color={t.green} />}
            title={s.name}
            sub={`${s.provider} · ${s.priceCents ? 'desde ' + bs(s.priceCents) : 'cotización'} ${s.unitLabel}`}
            end={<Text style={[body(15), { color: t.mute }]}>›</Text>}
            onPress={() => sheet(<RequestSheet s={s} />)}
          />
        ))}
      </View>
      <Sec title="Mis pedidos" />
      <View style={{ gap: 10, marginHorizontal: 16 }}>
        {(reqs.data ?? []).map((r) => (
          <Item
            key={r.id}
            lead={<Ico icon={r.icon as IconName} color={t.ink} />}
            title={r.serviceName}
            sub={`${shortD(r.date)} ${r.time} · ${r.provider}`}
            end={
              <View style={{ alignItems: 'flex-end', gap: 6 }}>
                {chip(r)}
                {r.status === 'CONFIRMADO' && <Button small variant="soft" title="Calificar" onPress={() => sheet(<RateSheet r={r} />)} />}
              </View>
            }
          />
        ))}
        {reqs.data && reqs.data.length === 0 && <Mute>Todavía no pediste servicios.</Mute>}
      </View>
      <Text style={[body(12), { color: t.mute, marginHorizontal: 20, marginTop: 12 }]}>Proveedores de ejemplo habilitados por la administración. Se paga al completar, a tu cuenta.</Text>
      <View style={{ height: 24 }} />
    </Page>
  );
}
