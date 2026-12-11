import { prisma } from '../lib/prisma';
import { esRequest, EMAIL_INDEX } from '../lib/es';

const CHUNK = 1000;

interface BulkResponse {
  errors?: boolean;
}

interface SearchResponse {
  hits: {
    total: number | { value: number };
    hits: Array<{
      _id: string;
      _source: Record<string, unknown>;
    }>;
  };
}

export async function indexEmailsByIds(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    for (let i = 0; i < ids.length; i += CHUNK) {
      const rows = await prisma.scheduledEmail.findMany({
        where: { id: { in: ids.slice(i, i + CHUNK) } },
        include: { sender: { select: { email: true } } },
      });
      if (rows.length === 0) continue;

      const lines: string[] = [];
      for (const r of rows) {
        lines.push(JSON.stringify({ index: { _index: EMAIL_INDEX, _id: r.id } }));
        lines.push(
          JSON.stringify({
            userId: r.userId,
            campaignId: r.campaignId,
            senderEmail: r.sender.email,
            toEmail: r.toEmail,
            subject: r.subject,
            body: r.body,
            status: r.status,
            starred: r.starred,
            scheduledAt: r.scheduledAt,
            sentAt: r.sentAt,
            previewUrl: r.previewUrl,
            lastError: r.lastError,
            rateLimitHits: r.rateLimitHits,
          }),
        );
      }

      const { data } = await esRequest<BulkResponse>({
        method: 'POST',
        path: '/_bulk?refresh=false',
        body: `${lines.join('\n')}\n`,
        contentType: 'application/x-ndjson',
      });

      if (data?.errors) {
        console.error('[search] bulk indexing reported item errors');
      }
    }
  } catch (err) {
    console.error(
      '[search] indexing failed (non-fatal):',
      err instanceof Error ? err.message : err,
    );
  }
}

export const indexEmail = (id: string) => indexEmailsByIds([id]);

export async function searchEmails(p: {
  userId: string;
  q?: string;
  status?: string[];
  page: number;
  pageSize: number;
}) {
  const payload = {
    from: (p.page - 1) * p.pageSize,
    size: p.pageSize,
    query: {
      bool: {
        filter: [
          { term: { userId: p.userId } },
          ...(p.status ? [{ terms: { status: p.status } }] : []),
        ],
        must: p.q
          ? [
              {
                multi_match: {
                  query: p.q,
                  fields: ['toEmail^2', 'subject^1.5', 'body'],
                  fuzziness: 'AUTO',
                },
              },
            ]
          : [{ match_all: {} }],
      },
    },
    ...(p.q ? {} : { sort: [{ scheduledAt: 'desc' as const }] }),
  };

  const { data } = await esRequest<SearchResponse>({
    method: 'POST',
    path: `/${EMAIL_INDEX}/_search`,
    body: JSON.stringify(payload),
  });

  const rawTotal = data?.hits?.total;
  const total =
    typeof rawTotal === 'number' ? rawTotal : (rawTotal?.value ?? 0);

  return {
    total,
    page: p.page,
    pageSize: p.pageSize,
    items: (data?.hits?.hits ?? []).map((h) => ({
      id: h._id,
      ...h._source,
    })),
  };
}
