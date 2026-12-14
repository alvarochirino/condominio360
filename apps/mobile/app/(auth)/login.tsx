import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../src/auth';
import { useTheme } from '../../src/theme';
import { Button, Card, ErrorText, Field, P } from '../../src/ui';

export default function Login() {
  const t = useTheme();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.primary }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end', padding: 20, gap: 20 }}>
        <View style={{ gap: 6 }}>
          <Text style={{ color: t.accent, fontWeight: '800', letterSpacing: 1 }}>⚡ SMART CHARGE</Text>
          <Text style={{ color: '#fff', fontSize: 34, fontWeight: '900' }}>CONDOMINIO 360</Text>
          <Text style={{ color: '#ffffffeb', fontSize: 15 }}>Tu condominio en el bolsillo: pagos, visitas, reservas y carga de tu auto.</Text>
        </View>
        <Card>
          <Field label="Correo" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          <Field label="Contraseña" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
          <ErrorText error={error} />
          <Button title="Ingresar" onPress={submit} loading={busy} disabled={!email || !password} />
          <P muted size={12}>Demo residente: residente@toborochi.bo · guardia: guardia@toborochi.bo · Demo2026!</P>
        </Card>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
