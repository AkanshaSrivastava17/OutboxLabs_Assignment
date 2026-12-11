import { useEffect, useRef, useState } from 'react';
import { Calendar, Clock } from 'lucide-react';
import { Button } from './ui/Button';
import { toLocalInput } from '../lib/format';

function tomorrowAt(hour: number, minute = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(hour, minute, 0, 0);
  return d;
}

const PRESETS = [
  { label: 'Tomorrow', getDate: () => tomorrowAt(9, 0) },
  { label: 'Tomorrow, 10:00 AM', getDate: () => tomorrowAt(10, 0) },
  { label: 'Tomorrow, 11:00 AM', getDate: () => tomorrowAt(11, 0) },
  { label: 'Tomorrow, 3:00 PM', getDate: () => tomorrowAt(15, 0) },
];

interface SendLaterPopoverProps {
  value: Date | null;
  onChange: (date: Date | null) => void;
}

export function SendLaterPopover({ value, onChange }: SendLaterPopoverProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Date | null>(value);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title={
          value
            ? `Scheduled for ${value.toLocaleString()}`
            : 'Schedule send time'
        }
        className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition ${
          value
            ? 'bg-brand-soft text-brand'
            : 'text-muted hover:bg-surface hover:text-ink'
        }`}
      >
        <Clock className="h-4.5 w-4.5" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Send Later"
          className="absolute right-0 z-30 mt-2 w-72 rounded-xl border border-border-subtle bg-white p-5 shadow-xl"
        >
          <h3 className="mb-3 text-base font-semibold text-ink">Send Later</h3>

          <label className="relative mb-3 block border-b border-border-subtle pb-2">
            <span className="sr-only">Pick date and time</span>
            <div className="flex items-center justify-between gap-2">
              <input
                type="datetime-local"
                value={draft ? toLocalInput(draft) : ''}
                onChange={(e) =>
                  setDraft(e.target.value ? new Date(e.target.value) : null)
                }
                placeholder="Pick date & time"
                className="w-full bg-transparent text-xs text-ink outline-none placeholder:text-muted"
              />
              <Calendar className="h-4 w-4 shrink-0 text-muted pointer-events-none" />
            </div>
          </label>

          <div className="space-y-1">
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setDraft(preset.getDate())}
                className="block w-full cursor-pointer rounded-lg px-2 py-2 text-left text-xs text-gray-600 transition hover:bg-surface-subtle hover:text-ink"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="mt-5 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setDraft(value);
                setOpen(false);
              }}
              className="cursor-pointer px-3 py-1.5 text-xs font-medium text-ink hover:text-muted"
            >
              Cancel
            </button>
            <Button
              variant="outline"
              pill
              onClick={() => {
                onChange(draft);
                setOpen(false);
              }}
              className="px-5 py-1.5 text-xs"
            >
              Done
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
