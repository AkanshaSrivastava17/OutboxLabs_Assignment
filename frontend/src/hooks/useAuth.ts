import axios from 'axios';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import type { User } from '../types';

export function useAuth() {
  return useQuery({
    queryKey: ['me'],
    retry: false,
    staleTime: 60_000,
    queryFn: async (): Promise<User | null> => {
      try {
        return (await api.get<User>('/api/auth/me')).data;
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) {
          return null;
        }
        throw err;
      }
    },
  });
}
