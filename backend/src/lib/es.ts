import { env } from '../config/env';

export const EMAIL_INDEX = 'emails';

interface EsRequestOptions {
  method: 'GET' | 'HEAD' | 'PUT' | 'POST';
  path: string;
  body?: string;
  contentType?: string;
}

function buildConnection() {
  const parsed = new URL(env.ELASTICSEARCH_URL);
  const headers: Record<string, string> = {};

  if (env.ELASTICSEARCH_API_KEY) {
    headers.Authorization = `ApiKey ${env.ELASTICSEARCH_API_KEY}`;
  } else if (parsed.username || parsed.password) {
    const creds = Buffer.from(
      `${decodeURIComponent(parsed.username)}:${decodeURIComponent(parsed.password)}`,
    ).toString('base64');
    headers.Authorization = `Basic ${creds}`;
  }

  // Strip embedded credentials from URL (Node fetch rejects credentials in URL)
  const baseUrl = `${parsed.protocol}//${parsed.host}${parsed.pathname.replace(/\/$/, '')}`;
  return { baseUrl, headers };
}

const conn = buildConnection();

/**
 * Sends a REST request compatible with both Elasticsearch 8 and OpenSearch 2/3
 * (avoids @elastic/elasticsearch v8's strict X-Elastic-Product header rejection on OpenSearch).
 */
export async function esRequest<T = unknown>(opts: EsRequestOptions): Promise<{
  status: number;
  data: T | null;
}> {
  const headers: Record<string, string> = { ...conn.headers };
  if (opts.contentType) {
    headers['content-type'] = opts.contentType;
  } else if (opts.body) {
    headers['content-type'] = 'application/json';
  }

  const res = await fetch(`${conn.baseUrl}${opts.path}`, {
    method: opts.method,
    headers,
    body: opts.body,
    signal: AbortSignal.timeout(10_000),
  });

  if (opts.method === 'HEAD') {
    return { status: res.status, data: null };
  }

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Search engine ${opts.method} ${opts.path} failed (${res.status}): ${text.slice(0, 300)}`);
  }

  return {
    status: res.status,
    data: text ? (JSON.parse(text) as T) : null,
  };
}

export async function ensureEmailIndex(): Promise<void> {
  const head = await esRequest({ method: 'HEAD', path: `/${EMAIL_INDEX}` });
  if (head.status === 200) return;

  await esRequest({
    method: 'PUT',
    path: `/${EMAIL_INDEX}`,
    body: JSON.stringify({
      mappings: {
        properties: {
          userId: { type: 'keyword' },
          campaignId: { type: 'keyword' },
          senderEmail: { type: 'keyword' },
          toEmail: { type: 'text', fields: { keyword: { type: 'keyword' } } },
          subject: { type: 'text' },
          body: { type: 'text' },
          status: { type: 'keyword' },
          starred: { type: 'boolean' },
          scheduledAt: { type: 'date' },
          sentAt: { type: 'date' },
          previewUrl: { type: 'keyword', index: false },
          lastError: { type: 'keyword', index: false },
          rateLimitHits: { type: 'integer' },
        },
      },
    }),
  });
}
