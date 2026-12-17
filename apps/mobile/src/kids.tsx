import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import { Icon } from './Icon';
import { body, useTheme } from './theme';
import { Button, Field, useToast } from './ui';

export const KIDS_CONSENT = 'Soy el adulto responsable de este velatacú y autorizo que use el Rincón de los velatacuses y Verde Toborochi con mi perfil familiar.';

/** Registro del velatacú con el consentimiento del adulto responsable (requisito del contenido infantil). */
export function ConsentForm({ onDone }: { onDone?: () => void }) {
  const t = useTheme();
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [ok, setOk] = useState(false);
  const add = useMutation({
    mutationFn: () => {
      const a = Number(age);
      if (name.trim().length < 2) throw new Error('Poné el nombre del velatacú');
      if (!(a >= 6 && a <= 17)) throw new Error('El rincón es pa’ velatacuses de 6 a 17 años');
      return api.kids.addProfile({ name: name.trim(), age: a, consent: true });
    },
    onSuccess: (k) => {
      setName('');
      setAge('');
      setOk(false);
      qc.invalidateQueries({ queryKey: ['kids'] });
      toast(`${k.name} quedó registrado`, 'check');
      onDone?.();
    },
    onError: (e) => toast(e instanceof Error ? e.message : 'No se pudo registrar', 'alert'),
  });
  return (
    <View style={{ gap: 12 }}>
      <Field label="Nombre del velatacú" value={name} onChangeText={setName} placeholder="Ej. Sofía" />
      <Field label="Edad" value={age} onChangeText={setAge} keyboardType="number-pad" placeholder="6 a 17" />
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: ok }} onPress={() => setOk(!ok)} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
        <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: ok ? t.green : t.line, backgroundColor: ok ? t.green : 'transparent', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
          {ok && <Icon name="check" size={14} color="#fff" strokeWidth={3} />}
        </View>
        <Text style={[body(14), { color: t.ink, flex: 1 }]}>{KIDS_CONSENT}</Text>
      </Pressable>
      <Button block title="Registrar con mi consentimiento" disabled={!ok} loading={add.isPending} onPress={() => add.mutate()} />
    </View>
  );
}

