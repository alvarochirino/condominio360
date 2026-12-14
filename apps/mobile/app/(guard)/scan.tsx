import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useMutation } from '@tanstack/react-query';
import type { AccessValidation } from '@condominio360/shared';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { useTheme } from '../../src/theme';
import { Button, Card, Chip, ErrorText, Field, H2, P, Row, Screen } from '../../src/ui';

export default function Scan() {
  const t = useTheme();
  const { logout, membership } = useAuth();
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
