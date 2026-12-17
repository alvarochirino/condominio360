import { useMemo, useState } from 'react';
import { Alert, Image, Pressable, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Parcel, ParcelOption } from '@condominio360/shared';
import { api } from '../../src/api';
import { takePhoto, uploadPhoto, type LocalPhoto } from '../../src/photo';
import { useTheme } from '../../src/theme';
import { Badge, Button, Card, Chip, ErrorText, Field, fmtTime, H2, P, Row, Screen, Sheet } from '../../src/ui';

/** Paquetería de portería (fase 9): unidad → qué llegó → empresa → foto → «Registrar y avisar». */
export default function GuardParcels() {
  const t = useTheme();
  const qc = useQueryClient();
  const units = useQuery({ queryKey: ['units'], queryFn: () => api.units.list() });
  const condo = useQuery({ queryKey: ['condominium'], queryFn: api.condominiums.current });
  const opts = useQuery({ queryKey: ['parcel-options'], queryFn: () => api.parcels.options() });
  const waiting = useQuery({ queryKey: ['parcels', 'RECEIVED'], queryFn: () => api.parcels.list({ status: 'RECEIVED' }) });
  const [search, setSearch] = useState('');
  const [unitId, setUnitId] = useState<string | null>(null);
  const [desc, setDesc] = useState<ParcelOption | null>(null);
  const [descText, setDescText] = useState('');
  const [emp, setEmp] = useState<ParcelOption | null>(null);
  const [empText, setEmpText] = useState('');
  const [photo, setPhoto] = useState<LocalPhoto | null>(null);
  const [photoErr, setPhotoErr] = useState<unknown>(null);
  const [view, setView] = useState<Parcel | null>(null);

  const photoRequired = condo.data?.settings.parcelPhotoRequired ?? true;
  const descOpts = (opts.data ?? []).filter((o) => o.kind === 'DESCRIPCION');
  const empOpts = (opts.data ?? []).filter((o) => o.kind === 'EMPRESA');
  // Sin lista cargada, queda el texto libre de siempre.
  const descFree = !descOpts.length || !!desc?.freeText;
  const empFree = !empOpts.length || !!emp?.freeText;
  const descOk = descFree ? descText.trim().length >= 2 : !!desc;
  const ready = !!unitId && descOk && (!photoRequired || !!photo);

  const filtered = useMemo(
    () => (units.data ?? []).filter((u) => !search || u.code.toLowerCase().includes(search.toLowerCase())).slice(0, 12),
    [units.data, search],
  );

  const shoot = async (source: 'camera' | 'library') => {
    setPhotoErr(null);
    try {
      const p = await takePhoto(source);
      if (p) setPhoto(p);
    } catch (e) {
      setPhotoErr(e);
    }
  };

  const create = useMutation({
    mutationFn: async () => {
      const up = photo ? await uploadPhoto(photo, 'paquete.jpg') : null;
      return api.parcels.create({
        unitId: unitId!,
        optionId: desc?.id,
        description: descFree ? descText.trim() : undefined,
        carrierOptionId: emp?.id,
        carrier: empFree ? empText.trim() || undefined : undefined,
        photoFileId: up?.id,
      });
    },
    onSuccess: () => {
      setUnitId(null);
      setSearch('');
      setDesc(null);
      setDescText('');
      setEmp(null);
      setEmpText('');
      setPhoto(null);
      void qc.invalidateQueries({ queryKey: ['parcels'] });
    },
  });
  const deliver = useMutation({
    mutationFn: ({ id, to }: { id: string; to: string }) => api.parcels.deliver(id, to),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['parcels'] }),
  });

  return (
    <Screen title="Paquetería" onRefresh={() => void waiting.refetch()} refreshing={waiting.isFetching}>
      <Card>
        <H2>Registrar paquete</H2>
        <Field label="Buscar unidad" value={search} onChangeText={setSearch} autoCapitalize="characters" />
        <Row gap={6} wrap>
          {filtered.map((u) => <Chip key={u.id} label={u.code} active={unitId === u.id} onPress={() => setUnitId(u.id)} />)}
        </Row>

        <P bold>¿Qué llegó?</P>
        {descOpts.length > 0 && (
          <Row gap={6} wrap>
            {descOpts.map((o) => <Chip key={o.id} label={o.label} active={desc?.id === o.id} onPress={() => setDesc(o)} />)}
          </Row>
        )}
        {descFree && <Field label={descOpts.length ? 'Contá qué es' : 'Descripción'} value={descText} onChangeText={setDescText} placeholder="Caja mediana" />}

        <P bold>Empresa</P>
        {empOpts.length > 0 && (
          <Row gap={6} wrap>
            {empOpts.map((o) => <Chip key={o.id} label={o.label} active={emp?.id === o.id} onPress={() => setEmp(emp?.id === o.id ? null : o)} />)}
          </Row>
        )}
        {empFree && <Field label={empOpts.length ? '¿Cuál empresa?' : 'Empresa'} value={empText} onChangeText={setEmpText} placeholder="DHL, PedidosYa…" />}

        <P bold>{photoRequired ? 'Foto del paquete' : 'Foto del paquete (opcional)'}</P>
        {photo ? (
          <View style={{ gap: 8 }}>
            <Image source={{ uri: photo.uri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 14, backgroundColor: t.line }} resizeMode="cover" accessibilityLabel="Vista previa de la foto del paquete" />
            <Button small variant="secondary" icon="camera" title="Repetir" onPress={() => void shoot('camera')} />
          </View>
        ) : (
          <Row gap={8}>
            <View style={{ flex: 1 }}><Button block icon="camera" title="Sacar foto" onPress={() => void shoot('camera')} /></View>
            <Button variant="secondary" title="Galería" onPress={() => void shoot('library')} />
          </Row>
        )}
        <ErrorText error={photoErr ?? create.error} />
        <Button title="Registrar y avisar" disabled={!ready} loading={create.isPending} onPress={() => create.mutate()} />
      </Card>

      <H2>En portería ({waiting.data?.length ?? 0})</H2>
      {waiting.data?.map((p) => (
        <Card key={p.id}>
          <Row gap={10}>
            {p.photoUrl ? (
              <Pressable onPress={() => setView(p)} accessibilityRole="imagebutton" accessibilityLabel={`Ver foto del paquete de ${p.unitCode}`}>
                <Image source={{ uri: p.photoUrl }} style={{ width: 56, height: 56, borderRadius: 10, backgroundColor: t.line }} />
              </Pressable>
            ) : null}
            <View style={{ flex: 1, gap: 4 }}>
              <Row gap={8}>
                <Badge tone="warn" label={p.unitCode ?? ''} />
                <P bold>{p.description}</P>
              </Row>
              <P muted>{[p.carrier, fmtTime(p.receivedAt), p.pickupCode].filter(Boolean).join(' · ')}</P>
            </View>
          </Row>
          <Button
            small
            variant="secondary"
            title="Entregar"
            onPress={() =>
              Alert.prompt
                ? Alert.prompt('¿Quién recibe?', undefined, (to) => to && deliver.mutate({ id: p.id, to }))
                : deliver.mutate({ id: p.id, to: `Residente ${p.unitCode}` })
            }
          />
        </Card>
      ))}

      <Sheet visible={!!view} onClose={() => setView(null)}>
        {view?.photoUrl ? (
          <View style={{ gap: 10 }}>
            <Image source={{ uri: view.photoUrl }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: 16, backgroundColor: t.line }} resizeMode="contain" accessibilityLabel="Foto del paquete" />
            <P bold>{`${view.unitCode} · ${view.description}`}</P>
            <Button title="Cerrar" variant="secondary" onPress={() => setView(null)} />
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
