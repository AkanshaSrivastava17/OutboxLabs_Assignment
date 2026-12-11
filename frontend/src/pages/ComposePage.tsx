import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlignLeft,
  ArrowLeft,
  Bold,
  ChevronDown,
  Italic,
  List,
  ListOrdered,
  Paperclip,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { fetchSenders, scheduleEmails } from '../api/emails';
import { extractEmails, isValidEmail } from '../lib/csv';
import { Button } from '../components/ui/Button';
import { SendLaterPopover } from '../components/SendLaterPopover';

export function ComposePage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const idempotencyKey = useRef(crypto.randomUUID());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);

  const { data: sendersData } = useQuery({
    queryKey: ['senders'],
    queryFn: fetchSenders,
  });

  const [senderId, setSenderId] = useState<string>('');
  const [recipients, setRecipients] = useState<string[]>([]);
  const [toInput, setToInput] = useState('');
  const [showAllChips, setShowAllChips] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [delaySeconds, setDelaySeconds] = useState<number>(2);
  const [hourlyLimit, setHourlyLimit] = useState<number>(200);
  const [sendAt, setSendAt] = useState<Date | null>(null);
  const [defaultsApplied, setDefaultsApplied] = useState(false);

  // Apply backend env defaults once loaded (no hardcoded limits)
  useEffect(() => {
    if (sendersData?.defaults && !defaultsApplied) {
      setDelaySeconds(sendersData.defaults.minDelaySeconds);
      setHourlyLimit(sendersData.defaults.maxHourlyLimit);
      setDefaultsApplied(true);
    }
  }, [sendersData, defaultsApplied]);

  const mutation = useMutation({
    mutationFn: scheduleEmails,
    onSuccess: ({ data }) => {
      toast.success(
        data.duplicate
          ? 'Campaign already scheduled'
          : `${data.total} email${data.total === 1 ? '' : 's'} scheduled`,
      );
      qc.invalidateQueries({ queryKey: ['emails'] });
      qc.invalidateQueries({ queryKey: ['counts'] });
      navigate('/app/scheduled');
    },
    onError: (err) => {
      const msg = axios.isAxiosError(err)
        ? (err.response?.data?.error ?? err.message)
        : 'Failed to schedule emails';
      toast.error(msg);
    },
  });

  async function handleFileChange(file: File | undefined) {
    if (!file) return;
    const text = await file.text();
    const parsed = extractEmails(text);
    if (parsed.length === 0) {
      toast.error('No valid email addresses found in file');
      return;
    }
    setUploadedFileName(file.name);
    setRecipients((prev) => [...new Set([...prev, ...parsed])]);
    toast.success(`Detected ${parsed.length} email address${parsed.length === 1 ? '' : 'es'} from ${file.name}`);
  }

  function addTypedRecipient() {
    const raw = toInput.trim().replace(/,$/, '');
    if (!raw) return;
    const extracted = extractEmails(raw);
    if (extracted.length > 0) {
      setRecipients((prev) => [...new Set([...prev, ...extracted])]);
      setToInput('');
    } else if (!isValidEmail(raw)) {
      toast.error('Enter a valid email address');
    }
  }

  function handleToKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',' || e.key === 'Tab') {
      if (toInput.trim()) {
        e.preventDefault();
        addTypedRecipient();
      }
    } else if (e.key === 'Backspace' && !toInput && recipients.length > 0) {
      setRecipients((prev) => prev.slice(0, -1));
    }
  }

  function execFormat(command: string, value?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    if (editorRef.current) {
      setBody(editorRef.current.innerHTML);
    }
  }

  function handleSubmit() {
    let finalRecipients = recipients;
    if (toInput.trim()) {
      const extra = extractEmails(toInput);
      if (extra.length > 0) {
        finalRecipients = [...new Set([...recipients, ...extra])];
        setRecipients(finalRecipients);
        setToInput('');
      }
    }

    const plainBody = (editorRef.current?.innerText ?? body).trim();
    if (finalRecipients.length === 0) {
      toast.error('Add at least one recipient or upload a CSV/text list');
      return;
    }
    if (!subject.trim()) {
      toast.error('Subject is required');
      return;
    }
    if (!plainBody) {
      toast.error('Email body is required');
      return;
    }

    mutation.mutate({
      subject: subject.trim(),
      body: editorRef.current?.innerHTML || body,
      recipients: finalRecipients,
      startTime: (sendAt ?? new Date()).toISOString(),
      delaySeconds: Math.max(0, Number(delaySeconds) || 0),
      hourlyLimit: Math.max(1, Number(hourlyLimit) || 1),
      ...(senderId ? { senderId } : {}),
      idempotencyKey: idempotencyKey.current,
    });
  }

  const visibleChips = showAllChips ? recipients : recipients.slice(0, 3);
  const hiddenCount = recipients.length - visibleChips.length;

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-white">
      {/* Top Compose Header matching Figma */}
      <header className="flex items-center justify-between border-b border-border-subtle px-8 py-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/app/scheduled')}
            aria-label="Back to Scheduled"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-ink transition hover:bg-surface"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-lg font-semibold text-ink">Compose New Email</h1>
        </div>

        <div className="flex items-center gap-3">
          {/* File upload trigger icon with detected count badge */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Upload CSV/TXT leads list"
            className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-muted transition hover:bg-surface hover:text-brand"
          >
            <Paperclip className="h-4.5 w-4.5" />
            {recipients.length > 0 && (
              <span className="absolute -right-0.5 -bottom-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-white">
                {recipients.length}
              </span>
            )}
          </button>

          {/* Send Later Popover */}
          <SendLaterPopover value={sendAt} onChange={setSendAt} />

          {/* Send / Send Later Primary Outlined Pill Button */}
          <Button
            variant="outline"
            pill
            loading={mutation.isPending}
            onClick={handleSubmit}
            className="px-6 py-2 text-sm font-medium"
          >
            {sendAt ? 'Send Later' : 'Send'}
          </Button>
        </div>
      </header>

      {/* Hidden CSV / TXT File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.txt,text/csv,text/plain"
        className="hidden"
        onChange={(e) => {
          void handleFileChange(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Compose Form Body */}
      <div className="mx-auto w-full max-w-4xl flex-1 px-8 py-6">
        <div className="space-y-4">
          {/* From Row */}
          <div className="flex items-center gap-4">
            <label
              htmlFor="sender-select"
              className="w-16 shrink-0 text-sm text-muted"
            >
              From
            </label>
            <div className="relative">
              <select
                id="sender-select"
                value={senderId}
                onChange={(e) => setSenderId(e.target.value)}
                className="appearance-none rounded-lg bg-surface py-1.5 pr-8 pl-3.5 text-sm font-medium text-ink outline-none focus:ring-2 focus:ring-brand/25"
              >
                <option value="">
                  Automatic (Round-Robin
                  {sendersData?.senders.length
                    ? ` · ${sendersData.senders.length} senders`
                    : ''}
                  )
                </option>
                {sendersData?.senders.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.email}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            </div>
          </div>

          {/* To Row with Chips + Upload List link */}
          <div className="flex items-center gap-4 border-b border-border-subtle pb-3">
            <span className="w-16 shrink-0 text-sm text-muted">To</span>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              {visibleChips.map((email) => (
                <span
                  key={email}
                  className="inline-flex items-center gap-1 rounded-full border border-brand bg-brand-soft/60 px-2.5 py-0.5 text-xs font-medium text-ink"
                >
                  {email}
                  <button
                    type="button"
                    aria-label={`Remove ${email}`}
                    onClick={() =>
                      setRecipients((prev) => prev.filter((r) => r !== email))
                    }
                    className="cursor-pointer text-muted hover:text-ink"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}

              {hiddenCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowAllChips(true)}
                  className="cursor-pointer rounded-full border border-brand bg-brand-soft/60 px-2.5 py-0.5 text-xs font-medium text-ink hover:bg-brand-soft"
                >
                  +{hiddenCount}
                </button>
              )}

              {showAllChips && recipients.length > 3 && (
                <button
                  type="button"
                  onClick={() => setShowAllChips(false)}
                  className="cursor-pointer text-xs text-muted underline"
                >
                  Collapse
                </button>
              )}

              <input
                type="text"
                value={toInput}
                onChange={(e) => setToInput(e.target.value)}
                onKeyDown={handleToKeyDown}
                onBlur={addTypedRecipient}
                placeholder={
                  recipients.length === 0 ? 'recipient@example.com' : 'Add email...'
                }
                aria-label="Recipient email addresses"
                className="min-w-[160px] flex-1 bg-transparent text-sm text-ink placeholder:text-gray-400 outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-sm font-medium text-brand hover:text-brand-dark"
            >
              <Upload className="h-4 w-4" />
              Upload List
            </button>
          </div>

          {/* Detected CSV Summary */}
          {recipients.length > 0 && (
            <div className="flex items-center justify-between pl-20 text-xs text-muted">
              <span>
                {uploadedFileName ? `${uploadedFileName}: ` : ''}
                <strong className="text-ink">{recipients.length}</strong> email
                address{recipients.length === 1 ? '' : 'es'} detected
                {sendAt && ` · Scheduled for ${sendAt.toLocaleString()}`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setRecipients([]);
                  setUploadedFileName('');
                }}
                className="cursor-pointer text-red-500 hover:underline"
              >
                Clear list
              </button>
            </div>
          )}

          {/* Subject Row */}
          <div className="flex items-center gap-4 border-b border-border-subtle pb-3">
            <label
              htmlFor="subject-input"
              className="w-16 shrink-0 text-sm text-muted"
            >
              Subject
            </label>
            <input
              id="subject-input"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject"
              className="flex-1 bg-transparent text-sm text-ink placeholder:text-gray-400 outline-none"
            />
          </div>

          {/* Delay between 2 emails & Hourly Limit Row matching Figma */}
          <div className="flex flex-wrap items-center gap-6 py-1">
            <label className="flex items-center gap-3 text-sm font-medium text-ink">
              Delay between 2 emails
              <input
                type="number"
                min={0}
                max={3600}
                value={delaySeconds}
                onChange={(e) => setDelaySeconds(Number(e.target.value))}
                placeholder="00"
                className="w-16 rounded-lg border border-border-subtle px-2 py-1.5 text-center text-sm text-ink outline-none focus:border-brand"
              />
              <span className="text-xs font-normal text-muted">sec</span>
            </label>

            <label className="flex items-center gap-3 text-sm font-medium text-ink">
              Hourly Limit
              <input
                type="number"
                min={1}
                max={sendersData?.defaults.maxHourlyLimit ?? 100000}
                value={hourlyLimit}
                onChange={(e) => setHourlyLimit(Number(e.target.value))}
                placeholder="00"
                className="w-20 rounded-lg border border-border-subtle px-2 py-1.5 text-center text-sm text-ink outline-none focus:border-brand"
              />
            </label>
          </div>

          {/* Rich Text Editor Box matching Figma */}
          <div className="rounded-xl bg-surface-subtle p-4">
            <div className="mb-3 inline-flex flex-wrap items-center gap-1 rounded-lg border border-border-subtle bg-white px-2.5 py-1.5 text-muted">
              <button
                type="button"
                title="Undo"
                onClick={() => execFormat('undo')}
                className="cursor-pointer rounded p-1.5 hover:bg-surface hover:text-ink"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Redo"
                onClick={() => execFormat('redo')}
                className="cursor-pointer rounded p-1.5 hover:bg-surface hover:text-ink"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
              <span className="mx-1 h-4 w-px bg-border-subtle" />
              <button
                type="button"
                title="Bold"
                onClick={() => execFormat('bold')}
                className="cursor-pointer rounded p-1.5 hover:bg-surface hover:text-ink"
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Italic"
                onClick={() => execFormat('italic')}
                className="cursor-pointer rounded p-1.5 hover:bg-surface hover:text-ink"
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Underline"
                onClick={() => execFormat('underline')}
                className="cursor-pointer rounded p-1.5 hover:bg-surface hover:text-ink"
              >
                <Underline className="h-3.5 w-3.5" />
              </button>
              <span className="mx-1 h-4 w-px bg-border-subtle" />
              <button
                type="button"
                title="Align Left"
                onClick={() => execFormat('justifyLeft')}
                className="cursor-pointer rounded p-1.5 hover:bg-surface hover:text-ink"
              >
                <AlignLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Ordered List"
                onClick={() => execFormat('insertOrderedList')}
                className="cursor-pointer rounded p-1.5 hover:bg-surface hover:text-ink"
              >
                <ListOrdered className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Bullet List"
                onClick={() => execFormat('insertUnorderedList')}
                className="cursor-pointer rounded p-1.5 hover:bg-surface hover:text-ink"
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Quote"
                onClick={() => execFormat('formatBlock', 'blockquote')}
                className="cursor-pointer rounded p-1.5 hover:bg-surface hover:text-ink"
              >
                <Quote className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Strikethrough"
                onClick={() => execFormat('strikeThrough')}
                className="cursor-pointer rounded p-1.5 hover:bg-surface hover:text-ink"
              >
                <Strikethrough className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="relative">
              {!body.replace(/<[^>]*>/g, '').trim() && (
                <span className="pointer-events-none absolute top-0 left-0 text-sm text-gray-400">
                  Type Your Reply...
                </span>
              )}
              <div
                ref={editorRef}
                contentEditable
                suppressContentEditableWarning
                onInput={(e) => setBody(e.currentTarget.innerHTML)}
                aria-label="Email body"
                className="min-h-[280px] text-sm leading-relaxed text-ink outline-none"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
