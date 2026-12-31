import React from 'react';
import { authService, setSessionCredentials, syncAPIBaseURL } from '../services/api';
import { getEditionFromBackend, normalizeEdition, Edition } from '../config/editions';
import { supabaseAuthService, isSupabaseConfigured } from '../services/supabase';
import { CLIENT_DEMO_TOKEN, DEMO_STORAGE_KEY, isClientDemoToken } from '../demo/constants';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role?: string;
  tenantId?: string;
  mfaEnabled?: boolean;
  mustChangePassword?: boolean;
  edition: Edition;
  demo?: boolean;
}

export interface RegisterResult {
  requiresConfirmation?: boolean;
  email?: string;
  mfaRequired?: boolean;
  mfaSession?: string;
}

export type LoginResult = RegisterResult;

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  edition: Edition;
  isAuthenticated: boolean;
  isDemo: boolean;
  loading: boolean;
  supabaseEnabled: boolean;
  backendReachable: boolean;
  login: (email: string, password: string, edition: Edition) => Promise<LoginResult>;
  register: (
    name: string,
    email: string,
    password: string,
    edition: Edition,
    extras?: { first_name?: string; last_name?: string; organisation?: string; job_title?: string; country?: string; industry?: string; organisation_size?: string; accept_terms?: boolean },
  ) => Promise<RegisterResult>;
  supabaseLogin: (email: string, password: string, edition: Edition) => Promise<void>;
  supabaseRegister: (name: string, email: string, password: string, edition: Edition) => Promise<RegisterResult>;
  demoLogin: (edition: Edition) => Promise<void>;
  verifyMfa: (email: string, code: string, session: string, edition: Edition) => Promise<void>;
  refreshMe: () => Promise<void>;
  updateProfile: (name: string) => Promise<void>;
  changePassword: (currentPassword: string, nextPassword: string) => Promise<void>;
  logout: () => void;
  setEdition: (edition: Edition) => void;
  persistAuth: (payload: any) => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | undefined>(undefined);

function readDemoSession(): boolean {
  try {
    const demo = localStorage.getItem(DEMO_STORAGE_KEY) === '1';
    // Remove old versions of the console's persistent credentials on upgrade.
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
    localStorage.removeItem('api_base_url');
    return demo;
  } catch {
    return false;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = React.useState(true);
  const [token, setToken] = React.useState<string | null>(null);
  const [user, setUser] = React.useState<AuthUser | null>(null);
  const [backendReachable, setBackendReachable] = React.useState(false);

  const clearStoredAuth = React.useCallback(() => {
    setSessionCredentials(null);
    try {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('auth_user');
      localStorage.removeItem('app_edition');
      localStorage.removeItem('api_base_url');
      localStorage.removeItem(DEMO_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const persist = React.useCallback((nextToken: string | null, nextUser: AuthUser | null) => {
    setSessionCredentials(nextToken);
    try {
      if (isClientDemoToken(nextToken)) localStorage.setItem(DEMO_STORAGE_KEY, '1');
      else localStorage.removeItem(DEMO_STORAGE_KEY);
    } catch {
      // A blocked storage API must not prevent a valid in-memory session.
    }
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const applyMe = React.useCallback((nextToken: string, data: any, demoHint = false) => {
    const nextUser: AuthUser = {
      id: String(data?.id || data?.user_id || ''),
      name: String(data?.name || data?.email || ''),
      email: String(data?.email || ''),
      role: String(data?.role || 'viewer'),
      tenantId: data?.tenant_id ? String(data.tenant_id) : undefined,
      mfaEnabled: Boolean(data?.mfa_enabled),
      mustChangePassword: Boolean(data?.must_change_password),
      edition: normalizeEdition(data?.edition),
      demo: demoHint || Boolean(data?.demo),
    };
    persist(nextToken, nextUser);
    return nextUser;
  }, [persist]);

  React.useEffect(() => {
    let cancelled = false;
    const init = async () => {
      const demo = readDemoSession();

      let remote: { edition: string; features?: Record<string, any>; baseURL?: string } | null = null;
      try {
        remote = await getEditionFromBackend();
      } catch {
        remote = null;
      }
      if (cancelled) return;
      syncAPIBaseURL();
      setBackendReachable(Boolean(remote?.edition));

      let sbToken: string | null = null;
      let sbSessionUser: any = null;
      try {
        const sbSession = await supabaseAuthService.getSession();
        if (sbSession?.access_token && sbSession?.user?.email) {
          sbToken = sbSession.access_token;
          sbSessionUser = sbSession.user;
        }
      } catch {
        sbToken = null;
      }

      if (cancelled) return;
      const nextToken = sbToken || (demo ? CLIENT_DEMO_TOKEN : null);
      if (!nextToken) {
        clearStoredAuth();
        if (!cancelled) setLoading(false);
        return;
      }

      if (isClientDemoToken(nextToken)) {
        // Rebuild the demo identity from fixed sample data.
        const demoUser: AuthUser = {
          id: 'demo',
          name: 'Demo User',
          email: 'demo@rivicq.local',
          role: 'operator',
          edition: 'community',
          demo: true,
        };
        persist(nextToken, demoUser);
        if (!cancelled) setLoading(false);
        return;
      }

      if (remote?.edition) {
        try {
          const me = await authService.me(nextToken);
          if (!cancelled) applyMe(nextToken, me.data || {}, false);
        } catch {
          if (!cancelled) {
            clearStoredAuth();
            setToken(null);
            setUser(null);
          }
        }
      } else if (sbToken && sbSessionUser?.email) {
        // Supabase-backed session without configured API backend: keep session but do not grant entitlements beyond server-known defaults.
        const sbUser: AuthUser = {
          id: String(sbSessionUser.id),
          name: String((sbSessionUser.user_metadata as any)?.name || sbSessionUser.email.split('@')[0]),
          email: String(sbSessionUser.email),
          edition: 'community',
        };
        persist(sbToken, sbUser);
      } else {
        // No authoritative backend to validate token/entitlement.
        if (!cancelled) {
          clearStoredAuth();
          setToken(null);
          setUser(null);
        }
      }
      if (!cancelled) setLoading(false);
    };

    init().catch(() => {
      if (!cancelled) {
        clearStoredAuth();
        setLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [applyMe, clearStoredAuth, persist]);

  const completeAuth = React.useCallback(async (payload: any): Promise<void> => {
    const candidate = payload?.access_token || payload?.token;
    if (typeof candidate !== 'string' || !candidate.trim() || isClientDemoToken(candidate)) {
      throw new Error('Authentication service returned an invalid response');
    }
    // Authorize only the identity request until the server has verified this token.
    const me = await authService.me(candidate);
    if (!me.data?.id && !me.data?.user_id) throw new Error('The server did not confirm an account');
    setSessionCredentials(candidate, payload?.refresh_token || null);
    applyMe(candidate, me.data, Boolean(payload?.demo_mode || payload?.user?.demo));
  }, [applyMe]);

  const persistAuth = completeAuth;

  const supabaseLogin = React.useCallback(async (email: string, password: string, _nextEdition: Edition) => {
    await supabaseAuthService.signIn(email, password);
    const sbToken = await supabaseAuthService.getSessionToken();
    if (!sbToken) throw new Error('Supabase session unavailable');
    if (backendReachable) {
      try {
        const me = await authService.me(sbToken);
        persist(sbToken, {
          id: String(me.data?.id || me.data?.user_id || ''),
          name: String(me.data?.name || email.split('@')[0]),
          email: String(me.data?.email || email),
          role: String(me.data?.role || 'viewer'),
          tenantId: me.data?.tenant_id ? String(me.data.tenant_id) : undefined,
          mfaEnabled: Boolean(me.data?.mfa_enabled),
          edition: normalizeEdition(me.data?.edition),
        });
        return;
      } catch {
        // fall through to clear
      }
    }
    clearStoredAuth();
    throw new Error('Unable to establish a server-validated session.');
  }, [backendReachable, clearStoredAuth, persist]);

  const supabaseRegister = React.useCallback(async (name: string, email: string, password: string, nextEdition: Edition): Promise<RegisterResult> => {
    const { session } = await supabaseAuthService.signUp(name, email, password, nextEdition);
    if (session?.access_token && backendReachable) {
      try {
        const me = await authService.me(session.access_token);
        applyMe(session.access_token, me.data || {}, false);
        return { requiresConfirmation: false };
      } catch {
        // ignore and fall through
      }
    }
    return { requiresConfirmation: true, email };
  }, [applyMe, backendReachable]);

  const login = React.useCallback(async (email: string, password: string, _nextEdition: Edition): Promise<LoginResult> => {
    if (backendReachable) {
      const response = await authService.login({ email, password });
      const data = response.data;
      if (data?.mfa_required) {
        return { mfaRequired: true, mfaSession: data.mfa_session, email };
      }
      await completeAuth(data);
      return { requiresConfirmation: false };
    }
    if (isSupabaseConfigured) {
      await supabaseLogin(email, password, 'community');
      return { requiresConfirmation: false };
    }
    throw new Error('No authenticated backend is available.');
  }, [backendReachable, completeAuth, supabaseLogin]);

  const register = React.useCallback(async (
    name: string,
    email: string,
    password: string,
    _nextEdition: Edition,
    extras?: { first_name?: string; last_name?: string; organisation?: string; job_title?: string; country?: string; industry?: string; organisation_size?: string; accept_terms?: boolean },
  ): Promise<RegisterResult> => {
    if (backendReachable) {
      const response = await authService.register({ name, email, password, ...extras });
      const data = response.data;
      if (data?.access_token) {
        await completeAuth(data);
        return { requiresConfirmation: false };
      }
      return { requiresConfirmation: true, email };
    }
    if (isSupabaseConfigured) {
      return supabaseRegister(name, email, password, 'community');
    }
    throw new Error('No authenticated backend is available.');
  }, [backendReachable, completeAuth, supabaseRegister]);

  const demoLogin = React.useCallback(async (_nextEdition: Edition) => {
    if (backendReachable) {
      let response;
      try {
        response = await authService.demo();
      } catch (err: any) {
        // A production server refuses demo accounts. The labelled sample
        // workspace runs in the browser and sends nothing to that server.
        if (err?.response?.data?.error !== 'demo_disabled') throw err;
      }
      if (response) {
        await completeAuth(response.data);
        return;
      }
    }
    const demoToken = CLIENT_DEMO_TOKEN;
    const demoUser: AuthUser = { id: 'demo', name: 'Demo User', email: 'demo@rivicq.local', role: 'operator', edition: 'community', demo: true };
    persist(demoToken, demoUser);
  }, [backendReachable, completeAuth, persist]);

  const verifyMfa = React.useCallback(async (email: string, code: string, session: string, _edition: Edition) => {
    const response = await authService.verifyMfa({ email, mfa_code: code, mfa_session: session });
    const data = response.data;
    await completeAuth(data);
  }, [completeAuth]);

  const refreshMe = React.useCallback(async () => {
    if (!token || isClientDemoToken(token)) return;
    try {
      const me = await authService.me();
      applyMe(token, me.data || {}, Boolean(user?.demo));
    } catch {
      clearStoredAuth();
      setToken(null);
      setUser(null);
    }
  }, [applyMe, clearStoredAuth, token, user?.demo]);

  const updateProfile = React.useCallback(async (name: string) => {
    await authService.patchMe({ name });
    await refreshMe();
  }, [refreshMe]);

  const changePassword = React.useCallback(async (currentPassword: string, nextPassword: string) => {
    await authService.changePassword(currentPassword, nextPassword);
    await refreshMe();
  }, [refreshMe]);

  const logout = React.useCallback(() => {
    void authService.logout().catch(() => undefined);
    void supabaseAuthService.signOut().catch(() => undefined);
    clearStoredAuth();
    setToken(null);
    setUser(null);
  }, [clearStoredAuth]);

  const setEdition = React.useCallback((_next: Edition) => {
    // Edition/entitlement is server-derived; ignore client requests.
  }, []);

  const value = React.useMemo<AuthContextValue>(() => ({
    user,
    token,
    edition: user?.edition || 'community',
    isAuthenticated: Boolean(token && user),
    isDemo: Boolean(user?.demo) || isClientDemoToken(token),
    loading,
    supabaseEnabled: isSupabaseConfigured,
    backendReachable,
    login,
    register,
    supabaseLogin,
    supabaseRegister,
    demoLogin,
    verifyMfa,
    refreshMe,
    updateProfile,
    changePassword,
    logout,
    setEdition,
    persistAuth,
  }), [user, token, loading, backendReachable, login, register, supabaseLogin, supabaseRegister, demoLogin, verifyMfa, refreshMe, updateProfile, changePassword, logout, setEdition, persistAuth]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextValue => {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
