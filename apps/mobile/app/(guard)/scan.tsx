import { useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { AccessValidation } from '@condominio360/shared';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { PetAvatar, speciesLabel } from '../../src/pets';
import { body, useTheme } from '../../src/theme';
import { Button, Card, Chip, ErrorText, Field, H2, P, Row, Screen } from '../../src/ui';

/** Fase 14: mascotas de la unidad con foto (portería no ve datos de salud). */
function UnitPets({ unitId }: { unitId: string }) {
  const t = useTheme();
  const q = useQuery({ queryKey: ['pets', 'basic', unitId], queryFn: () => api.pets.basic(unitId) });
  if (!q.data?.length) return null;
  return (
    <View style={{ marginTop: 10, gap: 6 }}>
      <P bold>Mascotas</P>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
        {q.data.map((p) => (
          <View key={p.id} style={{ alignItems: 'center', width: 84, gap: 4 }}>
            <PetAvatar pet={p} size={60} />
            <Text style={[body(13, 700), { color: t.ink }]} numberOfLines={1}>{p.name}</Text>
            <Text style={[body(11), { color: t.mute, textAlign: 'center' }]} numberOfLines={2}>{[speciesLabel(p.species), p.color].filter(Boolean).join(' · ')}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

export default function Scan() {
  const t = useTheme();
  const { logout, membership, hasModule } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const [direction, setDirection] = useState<'IN' | 'OUT'>('IN');
  const [manual, setManual] = useState('');
  const [result, setResult] = useState<AccessValidation | null>(null);
  const lock = useRef(false);

  const validate = useMutation({
    mutationFn: (code: string) => api.access.validate(code, direction),
    onSuccess: setResult,
    onSettled: () => setTimeout(() => (lock.current = false), 2500),
  });

  const onScan = (code: string) => {
    if (lock.current) return;
    lock.current = true;
    validate.mutate(code);
  };

  return (
    <Screen title="Portería" subtitle={membership?.condominiumName}>
      <Row gap={8}>
        <Chip label="Ingreso" active={direction === 'IN'} onPress={() => setDirection('IN')} />
        <Chip label="Salida" active={direction === 'OUT'} onPress={() => setDirection('OUT')} />
      </Row>

      {!permission?.granted ? (
        <Card>
          <P>Para leer los pases QR necesitamos acceso a la cámara.</P>
          <Button title="Permitir cámara" onPress={() => void requestPermission()} />
        </Card>
      ) : (
        <View style={{ height: 300, borderRadius: 20, overflow: 'hidden', borderWidth: 3, borderColor: t.accent }}>
          <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={(e) => onScan(e.data)} />
        </View>
      )}

      {result && (
        <Card tone={result.valid ? 'primary' : 'danger'}>
          <Text style={{ fontSize: 40, textAlign: 'center' }}>{result.valid ? '✅' : '⛔'}</Text>
          <H2>{result.message}</H2>
          {result.pass && (
            <>
              <P bold>{result.pass.visitorName}</P>
              <P muted>Unidad {result.pass.unitCode}{result.pass.vehiclePlate ? ` · placa ${result.pass.vehiclePlate}` : ''}</P>
              {hasModule('PETS') && <UnitPets unitId={result.pass.unitId} />}
            </>
          )}
        </Card>
      )}
      <ErrorText error={validate.error} />

      <Card>
        <H2>Ingresar código manualmente</H2>
        <Field label="Código del pase" value={manual} onChangeText={setManual} autoCapitalize="characters" placeholder="C360-XXXXXXXXXX" />
        <Button title="Validar" disabled={manual.length < 6} loading={validate.isPending} onPress={() => validate.mutate(manual)} />
      </Card>
      <Button variant="secondary" title="Cerrar sesión" onPress={() => void logout()} />
    </Screen>
  );
}
