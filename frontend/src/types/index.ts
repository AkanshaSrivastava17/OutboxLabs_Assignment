export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
}

export type EmailStatus = 'SCHEDULED' | 'PROCESSING' | 'SENT' | 'FAILED';
export type EmailView = 'scheduled' | 'sent';

export interface EmailRow {
  id: string;
  toEmail: string;
  subject: string;
  body: string;
  status: EmailStatus;
  starred: boolean;
  scheduledAt: string;
  sentAt: string | null;
  previewUrl: string | null;
  lastError: string | null;
  rateLimitHits: number;
  sender: { email: string };
}

export interface EmailCounts {
  scheduled: number;
  sent: number;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface SenderOption {
  id: string;
  email: string;
}

export interface SendersResponse {
  senders: SenderOption[];
  defaults: {
    minDelaySeconds: number;
    maxHourlyLimit: number;
  };
}

export interface ScheduleRequest {
  subject: string;
  body: string;
  recipients: string[];
  startTime: string;
  delaySeconds: number;
  hourlyLimit: number;
  senderId?: string;
  idempotencyKey: string;
}

export interface SlackStatus {
  connected: boolean;
  channel: string | null;
  team: string | null;
}
