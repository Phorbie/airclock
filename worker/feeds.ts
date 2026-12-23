// Fetching calendar files (.ics), for /api/ics and for the calendars an account
// keeps. Each file is cached for five minutes, keyed by its address.

export const ICS_MAX = 5 * 1024 * 1024;
export const ICS_TTL = 300;

export type Fetched = { ok: true; body: string; hit: boolean } | { ok: false; status: number; error: string };

/** The calendar file at this address (already checked by calendarUrl), from the cache when it can. */
export async function fetchIcs(target: URL, ctx: { waitUntil(p: Promise<unknown>): void }): Promise<Fetched> {
  const key = new Request(`https://ics.cache/${encodeURIComponent(target.href)}`);
  const cache = (caches as unknown as { default: Cache }).default;
  const hit = await cache.match(key);
  if (hit) return { ok: true, body: await hit.text(), hit: true };

  let res: Response;
  try {
    res = await fetch(target.href, {
      headers: { accept: 'text/calendar, text/plain;q=0.9, */*;q=0.1', 'user-agent': 'AirClock/2 (+https://airclock.net)' },
      redirect: 'follow',
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return { ok: false, status: 502, error: 'Couldn’t reach that calendar' };
  }
  if (!res.ok) return { ok: false, status: 502, error: `The calendar answered ${res.status}` };
  if (Number(res.headers.get('content-length') ?? 0) > ICS_MAX) return { ok: false, status: 413, error: 'That calendar is too big' };

  const body = await readCapped(res, ICS_MAX);
  if (body === null) return { ok: false, status: 413, error: 'That calendar is too big' };
  if (!/^\s*BEGIN:VCALENDAR/i.test(body.slice(0, 512).replace(/^\uFEFF/, ''))) {
    return { ok: false, status: 422, error: 'That address isn’t a calendar file (.ics)' };
  }
  ctx.waitUntil(cache.put(key, icsResponse(body)));
  return { ok: true, body, hit: false };
}

/** text/plain rather than text/calendar: Cloudflare compresses it on the way out. */
export function icsResponse(body: string) {
  return new Response(body, {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': `public, max-age=${ICS_TTL}`,
      'x-content-type-options': 'nosniff',
    },
  });
}

/** The calendar's own name (X-WR-CALNAME), if it gives one near the top. */
export function calendarName(body: string): string {
  const m = body.slice(0, 8192).match(/^X-WR-CALNAME(?:;[^:\r\n]*)?:(.*(?:\r?\n[ \t].*)*)/im);
  if (!m) return '';
  return m[1]
    .replace(/\r?\n[ \t]/g, '')
    .replace(/\\([,;\\])/g, '$1')
    .replace(/\\n/gi, ' ')
    .trim()
    .slice(0, 80);
}

/** A body as text, or null past max bytes. Stops reading there. */
export async function readCapped(res: { body: ReadableStream<Uint8Array> | null }, max: number): Promise<string | null> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.byteLength;
  }
  return new TextDecoder().decode(all);
}
