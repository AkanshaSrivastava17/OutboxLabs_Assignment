import { api } from './client';
import type {
  EmailCounts,
  EmailRow,
  EmailView,
  Paged,
  ScheduleRequest,
  SendersResponse,
} from '../types';

interface SearchHit {
  id: string;
  toEmail: string;
  subject: string;
  body?: string;
  status: EmailRow['status'];
  starred?: boolean;
  scheduledAt: string;
  sentAt: string | null;
  previewUrl?: string | null;
  lastError?: string | null;
  rateLimitHits?: number;
  senderEmail: string;
}

export async function fetchEmails(
  view: EmailView,
  q: string,
): Promise<{ rows: EmailRow[]; total: number }> {
  if (q.trim()) {
    const { data } = await api.get<Paged<SearchHit>>('/api/emails/search', {
      params: { q, view, pageSize: 50 },
    });
    return {
      total: data.total,
      rows: data.items.map((h) => ({
        id: h.id,
        toEmail: h.toEmail,
        subject: h.subject,
        body: h.body ?? '',
        status: h.status,
        starred: Boolean(h.starred),
        scheduledAt: h.scheduledAt,
        sentAt: h.sentAt,
        previewUrl: h.previewUrl ?? null,
        lastError: h.lastError ?? null,
        rateLimitHits: h.rateLimitHits ?? 0,
        sender: { email: h.senderEmail },
      })),
    };
  }

  const { data } = await api.get<Paged<EmailRow>>('/api/emails', {
    params: { view, pageSize: 50 },
  });
  return { rows: data.items, total: data.total };
}

export async function fetchCounts(): Promise<EmailCounts> {
  const { data } = await api.get<EmailCounts>('/api/emails/counts');
  return data;
}

export async function fetchEmailById(id: string): Promise<EmailRow> {
  const { data } = await api.get<EmailRow>(`/api/emails/${id}`);
  return data;
}

export async function toggleStarEmail(id: string): Promise<{ id: string; starred: boolean }> {
  const { data } = await api.patch<{ id: string; starred: boolean }>(`/api/emails/${id}/star`);
  return data;
}

export async function fetchSenders(): Promise<SendersResponse> {
  const { data } = await api.get<SendersResponse>('/api/senders');
  return data;
}

export const scheduleEmails = (body: ScheduleRequest) =>
  api.post<{ campaignId: string; total: number; duplicate: boolean }>(
    '/api/emails/schedule',
    body,
  );
