import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  Star,
} from 'lucide-react';
import clsx from 'clsx';
import { fetchEmailById, toggleStarEmail } from '../api/emails';
import { formatDetailDate } from '../lib/format';
import { Badge } from '../components/ui/Badge';
import { Spinner } from '../components/ui/Spinner';
import type { User } from '../types';

function sanitizeDisplayText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|blockquote)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .trim();
}

export function EmailDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useOutletContext<{ user: User }>();

  const { data: email, isLoading, isError } = useQuery({
    queryKey: ['email', id],
    queryFn: () => fetchEmailById(id!),
    enabled: Boolean(id),
  });

  const starMutation = useMutation({
    mutationFn: () => toggleStarEmail(id!),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['email', id] });
      qc.invalidateQueries({ queryKey: ['emails'] });
    },
  });

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center text-brand">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  if (isError || !email) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-12 text-center">
        <p className="text-sm text-red-600">Email not found.</p>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="mt-3 cursor-pointer text-sm font-medium text-brand underline"
        >
          Go back
        </button>
      </div>
    );
  }

  const senderEmail = email.sender?.email ?? 'sender@ethereal.email';
  const senderInitial = senderEmail[0]?.toUpperCase() ?? 'S';

  return (
    <div className="flex flex-1 flex-col bg-white">
      {/* Top Header matching Figma */}
      <header className="flex items-center justify-between border-b border-border-subtle px-8 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Back"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink transition hover:bg-surface"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="truncate text-lg font-semibold text-ink">
            {email.subject}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <Badge status={email.status} scheduledAt={email.scheduledAt} />

          {email.previewUrl && (
            <a
              href={email.previewUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-full border border-border-subtle px-3 py-1 text-xs font-medium text-brand hover:bg-brand-soft"
            >
              Ethereal Preview
              <ExternalLink className="h-3 w-3" />
            </a>
          )}

          <button
            type="button"
            onClick={() => starMutation.mutate()}
            aria-label={email.starred ? 'Unstar' : 'Star'}
            className="cursor-pointer p-1.5 text-gray-400 hover:text-amber-400"
          >
            <Star
              className={clsx(
                'h-4.5 w-4.5',
                email.starred && 'fill-amber-400 text-amber-400',
              )}
            />
          </button>

          <div className="h-5 w-px bg-border-subtle" />

          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-full object-cover"
            />
          ) : (
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-xs font-semibold text-white">
              {user.name[0]?.toUpperCase()}
            </span>
          )}
        </div>
      </header>

      {/* Email Detail Body */}
      <article className="mx-auto w-full max-w-4xl px-8 py-8">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
              {senderInitial}
            </span>
            <div>
              <div className="text-sm font-semibold text-ink">
                {senderEmail}
              </div>
              <div className="text-xs text-muted">to {email.toEmail}</div>
            </div>
          </div>

          <div className="text-xs text-muted">
            {email.sentAt
              ? `Sent ${formatDetailDate(email.sentAt)}`
              : `Scheduled ${formatDetailDate(email.scheduledAt)}`}
          </div>
        </div>

        {email.rateLimitHits > 0 && (
          <div className="mb-4 flex items-center gap-2 rounded-lg bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Deferred {email.rateLimitHits} time
            {email.rateLimitHits === 1 ? '' : 's'} due to per-sender hourly rate
            limit.
          </div>
        )}

        {email.lastError && (
          <div className="mb-4 flex items-center gap-2 rounded-lg bg-red-50 px-4 py-2.5 text-xs text-red-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Last SMTP error: {email.lastError}
          </div>
        )}

        <div className="pl-13 whitespace-pre-wrap text-sm leading-relaxed text-ink">
          {sanitizeDisplayText(email.body)}
        </div>
      </article>
    </div>
  );
}
