import { Redirect } from 'expo-router';

/** Ruta vieja (antes de la fase 10): los avisos y enlaces guardados abren el Rincón de los velatacuses. */
export default function ChangosRedirect() {
  return <Redirect href="/(resident)/velatacuses" />;
}
