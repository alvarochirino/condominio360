import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { ErrorBox } from '../components/ui';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <section className="login-hero">
        <h1>CONDOMINIO 360</h1>
        <p style={{ maxWidth: 460, fontSize: '1.05rem', lineHeight: 1.5 }}>
          La nueva generación de comunidades inteligentes: administración, pagos, accesos, reservas y movilidad
          eléctrica en una sola plataforma.
        </p>
      </section>
      <section className="login-form">
        <form className="card stack" onSubmit={submit}>
          <h2>Ingresar al panel</h2>
          <label>
            Correo
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </label>
          <label>
            Contraseña
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          <ErrorBox error={error} />
          <button disabled={busy}>{busy ? 'Ingresando…' : 'Ingresar'}</button>
          <p className="muted">Demo: admin@toborochi.bo · Demo2026!</p>
        </form>
      </section>
    </div>
  );
}
