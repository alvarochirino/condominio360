import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Me, MembershipSummary, ModuleKey } from '@condominio360/shared';
import { api, session } from './api';
import { registerForPush, unregisterPush } from './push';

export type Profile = 'resident' | 'guard';

interface AuthState {
  ready: boolean;
  me: Me | null;
  membership: MembershipSummary | null;
  profile: Profile | null;
  unitId: string | null;
  hasModule: (k: ModuleKey) => boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  selectMembership: (condominiumId: string) => void;
}

const Ctx = createContext<AuthState | null>(null);

function profileOf(m: MembershipSummary | null): Profile | null {
  if (!m) return null;
  if (m.role === 'GUARDIA') return 'guard';
  return 'resident';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [condoId, setCondoId] = useState<string | null>(null);

  const apply = useCallback((m: Me) => {
    // La app es para residentes y guardias; el personal administrativo usa el panel web.
    const usable = m.memberships.filter((x) => x.role === 'RESIDENTE' || x.role === 'GUARDIA' || x.units.length > 0);
    const first = usable[0] ?? null;
    session.setCondominiumId(first?.condominiumId ?? null);
    setCondoId(first?.condominiumId ?? null);
    setMe({ ...m, memberships: usable });
    void registerForPush();
  }, []);

  useEffect(() => {
    session.onUnauthorized(() => {
      setMe(null);
      qc.clear();
    });
    (async () => {
      try {
        if (await session.getAccessToken()) apply(await api.auth.me());
      } catch {
        setMe(null);
      } finally {
        setReady(true);
      }
    })();
  }, [apply, qc]);

  const value = useMemo<AuthState>(() => {
    const membership = me?.memberships.find((m) => m.condominiumId === condoId) ?? null;
    return {
      ready,
      me,
      membership,
      profile: profileOf(membership),
      unitId: membership?.units[0]?.id ?? null,
      hasModule: (k) => k === 'CORE' || !!membership?.modules.includes(k),
      login: async (email, password) => {
        const r = await api.auth.login({ email: email.trim().toLowerCase(), password });
        apply(r.user);
      },
      logout: async () => {
        await unregisterPush(); // antes del logout: todavía hay sesión para dar de baja el token
        await api.auth.logout().catch(() => undefined);
        setMe(null);
        qc.clear();
      },
      selectMembership: (id) => {
        session.setCondominiumId(id);
        setCondoId(id);
        qc.clear();
      },
    };
  }, [ready, me, condoId, apply, qc]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth fuera de AuthProvider');
  return v;
}
