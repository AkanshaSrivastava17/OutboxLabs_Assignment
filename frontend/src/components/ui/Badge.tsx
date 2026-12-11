import clsx from 'clsx';
import { Clock } from 'lucide-react';
import type { EmailStatus } from '../../types';
import { formatScheduledPill } from '../../lib/format';

interface BadgeProps {
  status: EmailStatus;
  scheduledAt?: string;
}

export function Badge({ status, scheduledAt }: BadgeProps) {
  if (status === 'SCHEDULED') {
    return (
      <span
        className={clsx(
          'inline-flex shrink-0 items-center gap-1 rounded-full bg-scheduled-bg px-2.5 py-0.5 text-xs font-medium text-scheduled-text',
        )}
      >
        <Clock className="h-3 w-3" />
        {scheduledAt ? formatScheduledPill(scheduledAt) : 'Scheduled'}
      </span>
    );
  }

  if (status === 'PROCESSING') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
        <Clock className="h-3 w-3" />
        Sending
      </span>
    );
  }

  if (status === 'FAILED') {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-600">
        Failed
      </span>
    );
  }

  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-muted">
      Sent
    </span>
  );
}
