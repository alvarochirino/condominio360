import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { STAFF_ROLES, type Me, type MembershipSummary } from '@condominio360/shared';
import { api, getAccessToken, session } from './api';

interface AuthState {
  me: Me | null;
  loading: boolean;
  membership: MembershipSummary | null;
  hasModule: (key: string) => boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  selectCondominium: (id: string) => void;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [condoId, setCondoId] = useState<string | null>(session.getCondominiumId());

  const applyMe = useCallback((m: Me) => {
    // El panel web es para personal: se ignoran membresías sólo de residente.
    const staff = m.memberships.filter((x) => STAFF_ROLES.includes(x.role));
    const current = staff.find((x) => x.condominiumId === session.getCondominiumId()) ?? staff[0];
    if (current) {
      session.setCondominiumId(current.condominiumId);
      setCondoId(current.condominiumId);
    }
    setMe({ ...m, memberships: staff });
  }, []);

  const refreshMe = useCallback(async () => {
    applyMe(await api.auth.me());
  }, [applyMe]);

  useEffect(() => {
    if (!getAccessToken()) {
      setLoading(false);
      return;
    }
    refreshMe()
      .catch(() => setMe(null))
      .finally(() => setLoading(false));
  }, [refreshMe]);

  const value = useMemo<AuthState>(() => {
    const membership = me?.memberships.find((m) => m.condominiumId === condoId) ?? null;
    return {
      me,
      loading,
      membership,
      hasModule: (key) => key === 'CORE' || !!membership?.modules.includes(key as never),
      login: async (email, password) => {
        const r = await api.auth.login({ email, password });
        applyMe(r.user);
        if (!r.user.memberships.some((m) => STAFF_ROLES.includes(m.role))) {
          await api.auth.logout();
          setMe(null);
          throw new Error('Tu cuenta es de residente: usá la app móvil CONDOMINIO 360.');
        }
      },
      logout: async () => {
        await api.auth.logout().catch(() => undefined);
        setMe(null);
        qc.clear();
      },
      selectCondominium: (id) => {
        session.setCondominiumId(id);
        setCondoId(id);
        qc.clear();
      },
      refreshMe,
    };
  }, [me, loading, condoId, applyMe, qc, refreshMe]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth fuera de AuthProvider');
  return ctx;
}
