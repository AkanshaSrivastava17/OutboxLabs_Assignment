import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchEmails } from '../api/emails';
import type { EmailView } from '../types';

export const useEmails = (view: EmailView, q: string) =>
  useQuery({
    queryKey: ['emails', view, q],
    queryFn: () => fetchEmails(view, q),
    refetchInterval: 5000,
    placeholderData: keepPreviousData,
  });
