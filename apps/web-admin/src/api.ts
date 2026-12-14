import { createApiClient, type AuthTokens } from '@condominio360/shared';

const ACCESS = 'c360.access';
const REFRESH = 'c360.refresh';
const CONDO = 'c360.condominium';

export const session = {
  getCondominiumId: () => localStorage.getItem(CONDO),
  setCondominiumId: (id: string) => localStorage.setItem(CONDO, id),
};

export const api = createApiClient({
  baseUrl: import.meta.env.VITE_API_URL ?? '/api/v1',
  getCondominiumId: session.getCondominiumId,
  tokens: {
    getAccessToken: () => localStorage.getItem(ACCESS),
    getRefreshToken: () => localStorage.getItem(REFRESH),
    setTokens: (t: AuthTokens) => {
      localStorage.setItem(ACCESS, t.accessToken);
      localStorage.setItem(REFRESH, t.refreshToken);
    },
    clear: () => {
      localStorage.removeItem(ACCESS);
      localStorage.removeItem(REFRESH);
    },
  },
  onUnauthorized: () => {
    window.location.href = '/login';
  },
});

export const getAccessToken = () => localStorage.getItem(ACCESS);
