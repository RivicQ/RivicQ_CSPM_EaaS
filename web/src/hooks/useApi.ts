import { useMemo } from 'react';
import instance from '../services/api';
import { useAuth } from '../context/AuthContext';

export function useApi() {
  const { backendReachable } = useAuth();
  const api = useMemo(() => {
    return {
      get: async (url: string, params?: any) => {
        try {
          const res = await instance.get(url, { params });
          return { success: true, data: res.data?.data ?? res.data };
        } catch {
          return { success: false, data: null };
        }
      },
      post: async (url: string, data?: any) => {
        try {
          const res = await instance.post(url, data);
          return { success: true, data: res.data?.data ?? res.data };
        } catch {
          return { success: false, data: null };
        }
      },
      put: async (url: string, data?: any) => {
        try {
          const res = await instance.put(url, data);
          return { success: true, data: res.data?.data ?? res.data };
        } catch {
          return { success: false, data: null };
        }
      },
      delete: async (url: string) => {
        try {
          const res = await instance.delete(url);
          return { success: true, data: res.data?.data ?? res.data };
        } catch {
          return { success: false, data: null };
        }
      },
    };
  }, []);

  return { api, isConnected: backendReachable, apiVersion: 'v1.3.0', config: {} };
}
