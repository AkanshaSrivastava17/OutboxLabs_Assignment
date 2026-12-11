import { api } from './client';
import type { SlackStatus } from '../types';

export const getSlackStatus = async (): Promise<SlackStatus> =>
  (await api.get<SlackStatus>('/api/slack/status')).data;

export const getSlackConnectUrl = async (): Promise<string> =>
  (await api.get<{ url: string }>('/api/slack/connect')).data.url;

export const disconnectSlack = () => api.delete('/api/slack');

export const sendTestSlack = () => api.post<{ sent: boolean }>('/api/slack/test');
