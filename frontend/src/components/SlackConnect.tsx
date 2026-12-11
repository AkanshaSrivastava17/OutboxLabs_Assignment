import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Hash, Unplug } from 'lucide-react';
import toast from 'react-hot-toast';
import axios from 'axios';
import {
  disconnectSlack,
  getSlackConnectUrl,
  getSlackStatus,
} from '../api/slack';
import { Button } from './ui/Button';

export function SlackConnect() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['slack'],
    queryFn: getSlackStatus,
  });

  const connect = useMutation({
    mutationFn: getSlackConnectUrl,
    onSuccess: (url) => {
      window.location.href = url;
    },
    onError: (err) => {
      const msg = axios.isAxiosError(err)
        ? (err.response?.data?.error ?? 'Could not start Slack OAuth')
        : 'Could not start Slack OAuth';
      toast.error(msg);
    },
  });

  const disconnect = useMutation({
    mutationFn: disconnectSlack,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['slack'] });
      toast.success('Slack disconnected');
    },
    onError: () => toast.error('Failed to disconnect Slack'),
  });

  if (data?.connected) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface-subtle px-3 py-2 text-xs">
        <div className="flex min-w-0 items-center gap-1.5 text-ink">
          <span className="h-2 w-2 shrink-0 rounded-full bg-brand" />
          <Hash className="h-3.5 w-3.5 shrink-0 text-muted" />
          <span className="truncate font-medium">
            {data.channel?.replace(/^#/, '') || 'Slack connected'}
          </span>
        </div>
        <button
          type="button"
          title="Disconnect Slack"
          disabled={disconnect.isPending}
          onClick={() => disconnect.mutate()}
          className="ml-2 cursor-pointer text-muted transition hover:text-red-600 disabled:opacity-50"
        >
          <Unplug className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <Button
      variant="secondary"
      loading={connect.isPending}
      onClick={() => connect.mutate()}
      className="w-full py-1.5 text-xs"
    >
      <Hash className="h-3.5 w-3.5 text-brand" />
      Connect Slack
    </Button>
  );
}
