// Which calendar addresses /api/ics will fetch. Apart from index.ts so the tests can load it.

/** The address to fetch, or why it can't be. */
export function calendarUrl(raw: string, allowPrivate = false): URL | string {
  let s = raw.trim();
  if (!s) return 'Give a calendar address';
  if (/^webcals?:\/\//i.test(s)) s = s.replace(/^webcals?:/i, 'https:');
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return 'That isn’t a web address';
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return 'Calendar addresses start with https://';
  if (u.username || u.password) return 'Calendar addresses with a password in them are not supported';
  if (u.port && !['80', '443'].includes(u.port) && !allowPrivate) return 'That port is not allowed';
  if (!allowPrivate && privateHost(u.hostname)) return 'That address is on a private network';
  u.hash = '';
  return u;
}

function privateHost(host: string) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (!h.includes('.') && !h.includes(':')) return true;
  const v4 = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b < 128) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b < 32) ||
      (a === 192 && b === 168)
    );
  }
  if (h.includes(':')) return h === '::' || h === '::1' || /^f[cd]/.test(h) || /^fe[89ab]/.test(h) || h.startsWith('::ffff:');
  return false;
}
