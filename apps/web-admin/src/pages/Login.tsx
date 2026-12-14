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
      <section className="panel">
        <div className="brand">
          <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
            <rect width="34" height="34" rx="9" fill="#1b7a4b" />
            <path d="M19 5 9 19h7l-2 10 11-15h-7z" fill="#35d3e6" />
          </svg>
          <div>
            <b>SMART CHARGE</b>
            <small>ARQPLAN SOLAR · v2.0</small>
          </div>
        </div>
        <form className="fstack" onSubmit={submit}>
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
          <button className="btn pri" disabled={busy}>{busy ? 'Ingresando…' : 'Ingresar'}</button>
          <p className="mute">Demo: admin@toborochi.bo · Demo2026!</p>
        </form>
      </section>
    </div>
  );
}
