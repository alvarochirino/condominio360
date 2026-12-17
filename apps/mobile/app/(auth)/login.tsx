import { useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, Text, View, type TextInput } from 'react-native';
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
  const passRef = useRef<TextInput>(null);

  async function submit() {
    if (!email || !password || busy) return;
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

  // El formulario está abajo: al abrir el teclado (Android de borde a borde e iOS) el contenido sube con
  // `padding` y se puede desplazar, así los campos y el botón quedan siempre a la vista.
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.primary }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end', padding: 20, gap: 20 }}
        >
          <View style={{ gap: 6 }}>
            <Text style={{ color: t.accent, fontWeight: '800', letterSpacing: 1 }}>⚡ SMART CHARGE</Text>
            <Text style={{ color: '#fff', fontSize: 34, fontWeight: '900' }}>CONDOMINIO 360</Text>
            <Text style={{ color: '#ffffffeb', fontSize: 15 }}>Tu condominio en el bolsillo: pagos, visitas, reservas y carga de tu auto.</Text>
          </View>
          <Card>
            <Field
              label="Correo"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => passRef.current?.focus()}
            />
            <Field
              ref={passRef}
              label="Contraseña"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="password"
              returnKeyType="go"
              onSubmitEditing={() => void submit()}
            />
            <ErrorText error={error} />
            <Button title="Ingresar" onPress={submit} loading={busy} disabled={!email || !password} />
            <P muted size={12}>Demo residente: residente@toborochi.bo · guardia: guardia@toborochi.bo · Demo2026!</P>
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
