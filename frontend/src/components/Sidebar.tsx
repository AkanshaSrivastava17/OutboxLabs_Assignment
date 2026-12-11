import { useState } from 'react';
import clsx from 'clsx';
import { NavLink, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Clock, LogOut, Send } from 'lucide-react';
import { api } from '../api/client';
import { fetchCounts } from '../api/emails';
import { Button } from './ui/Button';
import { SlackConnect } from './SlackConnect';
import type { User } from '../types';

const navItemClass = ({ isActive }: { isActive: boolean }) =>
  clsx(
    'flex items-center justify-between rounded-lg px-3 py-2 text-sm transition',
    isActive
      ? 'bg-brand-soft font-medium text-ink'
      : 'text-muted hover:bg-surface-subtle hover:text-ink',
  );

export function Sidebar({ user }: { user: User }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);

  const { data: counts } = useQuery({
    queryKey: ['counts'],
    queryFn: fetchCounts,
    refetchInterval: 5000,
  });

  async function handleLogout() {
    await api.post('/auth/logout');
    qc.setQueryData(['me'], null);
    qc.clear();
    navigate('/login');
  }

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-border-subtle bg-white px-4 py-5">
      {/* Brand Wordmark matching Figma */}
      <div className="mb-4 px-1">
        <span className="font-mono text-2xl font-black tracking-tighter text-ink select-none">
          ONB
        </span>
      </div>

      {/* User Card with Avatar, Name, Email & Dropdown Logout */}
      <div className="relative mb-4">
        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          className="flex w-full cursor-pointer items-center gap-3 rounded-xl bg-surface-subtle p-2.5 text-left transition hover:bg-surface"
        >
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="h-9 w-9 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white">
              {user.name[0]?.toUpperCase() || 'U'}
            </span>
          )}
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-sm font-semibold text-ink">
              {user.name}
            </div>
            <div className="truncate text-xs text-muted">{user.email}</div>
          </div>
          <ChevronDown
            className={clsx(
              'h-4 w-4 shrink-0 text-muted transition-transform',
              menuOpen && 'rotate-180',
            )}
          />
        </button>

        {menuOpen && (
          <div className="absolute right-0 left-0 z-20 mt-1.5 rounded-xl border border-border-subtle bg-white p-1.5 shadow-lg">
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-600 transition hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </button>
          </div>
        )}
      </div>

      {/* Outlined Pill Compose CTA matching Figma */}
      <Button
        variant="outline"
        pill
        onClick={() => navigate('/app/compose')}
        className="mb-6 w-full py-2 font-medium"
      >
        Compose
      </Button>

      {/* CORE Navigation */}
      <div className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-gray-400 uppercase">
        Core
      </div>
      <nav className="flex flex-col gap-1" aria-label="Email views">
        <NavLink to="/app/scheduled" className={navItemClass}>
          <span className="flex items-center gap-2.5">
            <Clock className="h-4 w-4 text-muted" />
            Scheduled
          </span>
          <span className="text-xs font-medium text-muted">
            {counts?.scheduled ?? 0}
          </span>
        </NavLink>
        <NavLink to="/app/sent" className={navItemClass}>
          <span className="flex items-center gap-2.5">
            <Send className="h-4 w-4 text-muted" />
            Sent
          </span>
          <span className="text-xs font-medium text-muted">
            {counts?.sent ?? 0}
          </span>
        </NavLink>
      </nav>

      {/* Bottom Integrations & Logout */}
      <div className="mt-auto flex flex-col gap-2 border-t border-border-subtle pt-4">
        <SlackConnect />
        <Button
          variant="ghost"
          onClick={handleLogout}
          className="w-full justify-start px-3 py-1.5 text-xs text-muted"
        >
          <LogOut className="h-3.5 w-3.5" />
          Logout
        </Button>
      </div>
    </aside>
  );
}
