/** Alta de mascota con foto (fase 14). */
import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PET_SPECIES, type PetSpecies } from '@condominio360/shared';
import { api } from '../../../src/api';
import { Pick } from '../../../src/community';
import { Hdr, Mute, Page, Toggle } from '../../../src/kit';
import { takePhoto, uploadPhoto, type LocalPhoto } from '../../../src/photo';
import { body, useTheme } from '../../../src/theme';
import { Button, ErrorText, Field, useToast } from '../../../src/ui';

type Sex = 'MACHO' | 'HEMBRA' | 'NS';

export default function NuevaMascota() {
  const t = useTheme();
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({ name: '', species: 'CANINO' as PetSpecies, breed: '', sex: 'NS' as Sex, sterilized: false, birthDate: '', color: '', microchip: '', allergies: '', municipalRegistry: '' });
  const [photo, setPhoto] = useState<LocalPhoto | null>(null);
  const [pErr, setPErr] = useState<unknown>(null);
  const shoot = async (src: 'camera' | 'library') => {
    setPErr(null);
    try {
      const p = await takePhoto(src);
      if (p) setPhoto(p);
    } catch (e) {
      setPErr(e);
    }
  };
  const save = useMutation({
    mutationFn: async () => {
      const up = photo ? await uploadPhoto(photo, 'mascota.jpg') : null;
      return api.pets.create({
        name: f.name.trim(),
        species: f.species,
        breed: f.breed || null,
        sex: f.sex === 'NS' ? null : f.sex,
        sterilized: f.sterilized,
        birthDate: f.birthDate || null,
        color: f.color || null,
        microchip: f.microchip || null,
        allergies: f.allergies || null,
        municipalRegistry: f.municipalRegistry || null,
        photoFileId: up?.id ?? null,
      });
    },
    onSuccess: (p) => {
      void qc.invalidateQueries({ queryKey: ['pets'] });
      toast(`¡Bienvenido, ${p.name}!`, 'check');
      router.replace({ pathname: '/(resident)/mascotas/[id]', params: { id: p.id } });
    },
  });
  const dateOk = !f.birthDate || /^\d{4}-\d{2}-\d{2}$/.test(f.birthDate);
  return (
    <Page>
      <Hdr title="Nueva mascota" />
      <View style={{ marginHorizontal: 16, gap: 12 }}>
        <View style={{ alignItems: 'center', gap: 10 }}>
          {photo ? (
            <Image source={{ uri: photo.uri }} style={{ width: 120, height: 120, borderRadius: 60, backgroundColor: t.line }} accessibilityLabel="Foto de la mascota" />
          ) : (
            <View style={{ width: 120, height: 120, borderRadius: 60, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={[body(13), { color: t.mute }]}>Sin foto</Text>
            </View>
          )}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button small variant="soft" icon="camera" title="Sacar foto" onPress={() => void shoot('camera')} />
            <Button small variant="soft" title="Galería" onPress={() => void shoot('library')} />
          </View>
          <Mute center>Portería ve su foto, nombre y color pa’ reconocerla.</Mute>
        </View>
        <Field label="Nombre" value={f.name} onChangeText={(name) => setF({ ...f, name })} placeholder="Toby" maxLength={40} />
        <Pick label="Especie" value={f.species} options={PET_SPECIES.map((s) => ({ key: s.key, label: s.label }))} onChange={(species) => setF({ ...f, species })} />
        <Field label="Raza (opcional)" value={f.breed} onChangeText={(breed) => setF({ ...f, breed })} placeholder="Mestizo" maxLength={60} />
        <Pick
          label="Sexo"
          value={f.sex}
          options={[
            { key: 'MACHO', label: 'Macho' },
            { key: 'HEMBRA', label: 'Hembra' },
            { key: 'NS', label: 'No sé' },
          ]}
          onChange={(sex) => setF({ ...f, sex })}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={[body(15), { color: t.ink, flex: 1 }]}>Esterilizada</Text>
          <Toggle on={f.sterilized} label="Esterilizada" onPress={() => setF({ ...f, sterilized: !f.sterilized })} />
        </View>
        <Field label="Fecha de nacimiento (AAAA-MM-DD, aprox.)" value={f.birthDate} onChangeText={(birthDate) => setF({ ...f, birthDate })} placeholder="2023-05-10" keyboardType="numbers-and-punctuation" maxLength={10} />
        <Field label="Color" value={f.color} onChangeText={(color) => setF({ ...f, color })} placeholder="Caramelo" maxLength={60} />
        <Field label="Microchip (opcional)" value={f.microchip} onChangeText={(microchip) => setF({ ...f, microchip: microchip.replace(/\D/g, '') })} keyboardType="number-pad" maxLength={15} />
        <Field label="Alergias (opcional)" value={f.allergies} onChangeText={(allergies) => setF({ ...f, allergies })} maxLength={200} />
        <Field label="Registro municipal (opcional)" value={f.municipalRegistry} onChangeText={(municipalRegistry) => setF({ ...f, municipalRegistry })} maxLength={40} />
        <ErrorText error={pErr ?? save.error} />
        <Button block title="Guardar mascota" icon="paw" disabled={!f.name.trim() || !dateOk} loading={save.isPending} onPress={() => save.mutate()} />
      </View>
      <View style={{ height: 24 }} />
    </Page>
  );
}
