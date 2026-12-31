import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import api, { authService, setSessionCredentials } from '../services/api';
import { AuthProvider, useAuth } from './AuthContext';
import { CLIENT_DEMO_TOKEN, DEMO_STORAGE_KEY } from '../demo/constants';

jest.mock('../config/editions', () => ({
  ...jest.requireActual('../config/editions'),
  getEditionFromBackend: async () => ({ edition: 'community' }),
}));

jest.mock('../services/supabase', () => ({
  isSupabaseConfigured: false,
  supabaseAuthService: {
    getSession: async () => null,
    signOut: async () => undefined,
  },
}));

const originalAdapter = api.defaults.adapter;
const seen: { url: string; bearer?: string; body?: string }[] = [];
let session: ReturnType<typeof useAuth>;
let failIdentity = false;

function Probe() {
  session = useAuth();
  return null;
}

beforeEach(() => {
  localStorage.clear();
  seen.length = 0;
  failIdentity = false;
  setSessionCredentials(null);
  api.defaults.adapter = async (config) => {
    const url = config.url || '';
    const bearer = config.headers.get('Authorization');
    seen.push({ url, bearer: bearer ? String(bearer) : undefined, body: config.data });
    if (failIdentity && url === '/auth/me') throw new Error('No verified user');
    const data = url === '/auth/login'
      ? { access_token: 'fixture-access', refresh_token: 'fixture-refresh' }
      : { id: 'fixture-id', tenant_id: 'fixture-tenant', role: 'viewer' };
    return { data, status: 200, statusText: 'OK', headers: {}, config };
  };
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  setSessionCredentials(null);
  localStorage.clear();
});

async function mountSession() {
  render(<AuthProvider><Probe /></AuthProvider>);
  await waitFor(() => expect(session.loading).toBe(false));
  expect(session.backendReachable).toBe(true);
}

test('discard old persisted identities and verify a new login before storing it in memory', async () => {
  localStorage.setItem('auth_token', 'old-fixture');
  localStorage.setItem('auth_user', '{}');
  await mountSession();
  expect(session.isAuthenticated).toBe(false);
  await act(async () => { await session.login('pilot@example.test', 'fixture', 'community'); });
  expect(session.isAuthenticated).toBe(true);
  expect(session.user?.tenantId).toBe('fixture-tenant');
  expect(seen.find(item => item.url === '/auth/me')?.bearer).toBe('Bearer fixture-access');
  expect(localStorage.getItem('auth_token')).toBeNull();
  expect(localStorage.getItem('auth_user')).toBeNull();
  expect(JSON.stringify(localStorage)).not.toContain('fixture-refresh');
  await act(async () => { session.logout(); });
  await waitFor(() => expect(seen.some(item => item.url === '/auth/logout')).toBe(true));
  const request = seen.find(item => item.url === '/auth/logout');
  expect(request?.bearer).toBe('Bearer fixture-access');
  expect(JSON.parse(request?.body || '{}')).toEqual({ refresh_token: 'fixture-refresh' });
  expect(session.isAuthenticated).toBe(false);
  await authService.me();
  expect(seen[seen.length - 1].bearer).toBeUndefined();
});

test('reject a failed identity check without persisting any session', async () => {
  await mountSession();
  failIdentity = true;
  await expect(session.login('pilot@example.test', 'fixture', 'community')).rejects.toThrow('No verified user');
  expect(session.isAuthenticated).toBe(false);
  expect(localStorage.getItem('auth_token')).toBeNull();
  failIdentity = false;
  await authService.me();
  expect(seen[seen.length - 1].bearer).toBeUndefined();
});

test('only send a live bearer to the configured API and never send the sample marker', async () => {
  setSessionCredentials('fixture-access');
  await api.get('/assets');
  await api.get('https://elsewhere.example.test/api/v1/assets');
  await api.get('//elsewhere.example.test/assets');
  await api.get('/assets', { baseURL: 'https://elsewhere.example.test/api/v1' });
  setSessionCredentials(CLIENT_DEMO_TOKEN);
  await api.get('/assets');
  expect(seen.map(item => item.bearer)).toEqual(['Bearer fixture-access', undefined, undefined, undefined, undefined]);
});

test('restore a labeled sample without trusting a saved account or edition', async () => {
  localStorage.setItem(DEMO_STORAGE_KEY, '1');
  localStorage.setItem('auth_user', JSON.stringify({ role: 'admin', edition: 'enterprise' }));
  await mountSession();
  expect(session.isDemo).toBe(true);
  expect(session.user?.role).toBe('operator');
  expect(session.edition).toBe('community');
  expect(localStorage.getItem('auth_user')).toBeNull();
});

test('open the in-browser sample when a live server has demo accounts switched off', async () => {
  await mountSession();
  const refuse = (error: string) => {
    api.defaults.adapter = async (config) => Promise.reject(Object.assign(new Error('refused'), {
      config, response: { status: 403, data: { error }, headers: {}, config, statusText: 'Forbidden' },
    }));
  };
  refuse('forbidden');
  await act(async () => { await expect(session.demoLogin('community')).rejects.toThrow('refused'); });
  expect(session.isAuthenticated).toBe(false);
  refuse('demo_disabled');
  await act(async () => { await session.demoLogin('community'); });
  expect(session.isDemo).toBe(true);
  expect(session.user?.role).toBe('operator');
});
