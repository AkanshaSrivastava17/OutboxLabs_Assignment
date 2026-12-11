import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ExternalLink,
  Filter,
  RefreshCw,
  Search,
  Star,
} from 'lucide-react';
import clsx from 'clsx';
import { useEmails } from '../hooks/useEmails';
import { useDebounce } from '../hooks/useDebounce';
import { toggleStarEmail } from '../api/emails';
import { stripHtmlPreview } from '../lib/format';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Spinner } from '../components/ui/Spinner';
import type { EmailView } from '../types';

export function EmailListPage({ view }: { view: EmailView }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [starredOnly, setStarredOnly] = useState(false);

  const searchValue = params.get('q') ?? '';
  const debouncedQuery = useDebounce(searchValue, 300);

  const { data, isLoading, isError, isFetching, refetch } = useEmails(
    view,
    debouncedQuery,
  );

  const starMutation = useMutation({
    mutationFn: toggleStarEmail,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['emails'] });
    },
  });

  const rows = starredOnly
    ? (data?.rows ?? []).filter((r) => r.starred)
    : (data?.rows ?? []);

  return (
    <div className="flex flex-1 flex-col bg-white">
      {/* Top Search & Action Bar matching Figma */}
      <header className="flex items-center gap-3 border-b border-border-subtle px-6 py-3.5">
        <div className="relative flex-1 max-w-xl">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={searchValue}
            onChange={(e) => {
              const val = e.target.value;
              setParams(val ? { q: val } : {}, { replace: true });
            }}
            placeholder="Search"
            aria-label="Search emails"
            className="w-full rounded-full bg-surface py-2 pr-4 pl-10 text-sm text-ink placeholder:text-gray-400 outline-none focus:ring-2 focus:ring-brand/25"
          />
        </div>

        <button
          type="button"
          onClick={() => setStarredOnly((s) => !s)}
          title={starredOnly ? 'Show all emails' : 'Filter starred emails'}
          className={clsx(
            'flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition',
            starredOnly
              ? 'bg-brand-soft text-brand'
              : 'text-muted hover:bg-surface hover:text-ink',
          )}
        >
          <Filter className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            refetch();
            qc.invalidateQueries({ queryKey: ['counts'] });
          }}
          title="Refresh list"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-muted transition hover:bg-surface hover:text-ink"
        >
          <RefreshCw className={clsx('h-4 w-4', isFetching && 'animate-spin')} />
        </button>
      </header>

      {/* List Content */}
      <main className="flex-1">
        {isLoading ? (
          <div className="flex items-center justify-center py-24 text-brand">
            <Spinner className="h-8 w-8" />
          </div>
        ) : isError ? (
          <div className="py-24 text-center">
            <p className="text-sm text-red-600">
              Could not load {view} emails.
            </p>
            <Button
              variant="outline"
              pill
              onClick={() => refetch()}
              className="mt-3 text-xs"
            >
              Retry
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            title={
              debouncedQuery
                ? 'No emails match your search'
                : starredOnly
                  ? 'No starred emails'
                  : view === 'sent'
                    ? 'No sent emails yet'
                    : 'No scheduled emails'
            }
            description={
              debouncedQuery
                ? 'Try a different recipient, subject, or keyword.'
                : view === 'sent'
                  ? 'Emails will appear here automatically once the BullMQ worker sends them.'
                  : 'Click Compose to schedule your first email campaign.'
            }
            action={
              !debouncedQuery && view === 'scheduled' ? (
                <Button
                  variant="outline"
                  pill
                  onClick={() => navigate('/app/compose')}
                >
                  Compose New Email
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ul className="divide-y divide-border-subtle/70">
            {rows.map((email) => (
              <li
                key={email.id}
                onClick={() => navigate(`/app/email/${email.id}`)}
                className="group flex cursor-pointer items-center gap-4 px-6 py-3.5 transition hover:bg-surface-subtle"
              >
                {/* Recipient */}
                <span className="w-52 shrink-0 truncate text-sm font-medium text-ink">
                  To: {email.toEmail}
                </span>

                {/* Status / Time Pill Badge */}
                <Badge status={email.status} scheduledAt={email.scheduledAt} />

                {/* Subject & Body Preview */}
                <div className="min-w-0 flex-1 truncate text-sm">
                  <span className="font-semibold text-ink">{email.subject}</span>
                  {email.body && (
                    <span className="text-muted">
                      {' '}
                      - {stripHtmlPreview(email.body)}
                    </span>
                  )}
                </div>

                {/* Ethereal Preview Link (for Sent emails) */}
                {email.previewUrl && (
                  <a
                    href={email.previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    title="Open in Ethereal Email"
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border-subtle px-2.5 py-0.5 text-xs font-medium text-brand hover:bg-brand-soft"
                  >
                    Preview
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}

                {/* Star Toggle */}
                <button
                  type="button"
                  aria-label={email.starred ? 'Unstar email' : 'Star email'}
                  onClick={(e) => {
                    e.stopPropagation();
                    starMutation.mutate(email.id);
                  }}
                  className="shrink-0 cursor-pointer p-1 text-gray-300 transition hover:text-amber-400"
                >
                  <Star
                    className={clsx(
                      'h-4 w-4',
                      email.starred && 'fill-amber-400 text-amber-400',
                    )}
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
