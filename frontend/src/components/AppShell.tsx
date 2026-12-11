import { useEffect } from 'react';
import { Outlet, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Sidebar } from './Sidebar';
import type { User } from '../types';

export function AppShell({ user }: { user: User }) {
  const [params, setParams] = useSearchParams();
  const qc = useQueryClient();

  useEffect(() => {
    const slack = params.get('slack');
    if (!slack) return;
    if (slack === 'connected') {
      toast.success('Slack connected for rate-limit alerts');
      qc.invalidateQueries({ queryKey: ['slack'] });
    } else {
      toast.error('Slack connection failed');
    }
    const next = new URLSearchParams(params);
    next.delete('slack');
    setParams(next, { replace: true });
  }, [params, setParams, qc]);

  return (
    <div className="flex min-h-screen bg-white">
      <Sidebar user={user} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Outlet context={{ user }} />
      </div>
    </div>
  );
}
