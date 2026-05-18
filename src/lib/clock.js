/**
 * Clock engine. Pure DOM, no framework.
 *
 * Two Intl.DateTimeFormat instances are cached per timezone:
 *   - one for time parts (hour/minute/second)
 *   - one for the date line
 * Re-rendering happens once a second, aligned to wall-clock seconds so the
 * tick stays in sync with the OS clock even after tab throttling.
 */

const timeFormatters = new Map();
const dateFormatters = new Map();

function timeFormatter(tz, hour12) {
  const key = `${tz}|${hour12 ? 12 : 24}`;
  let f = timeFormatters.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12,
    });
    timeFormatters.set(key, f);
  }
  return f;
}

const DATE_FORMAT_OPTS = {
  short: { year: 'numeric', month: 'numeric', day: 'numeric' },
  med:   { weekday: 'short', month: 'short',  day: 'numeric' },
  long:  { weekday: 'long',  year: 'numeric', month: 'long',  day: 'numeric' },
  iso:   null, // handled separately to force YYYY-MM-DD regardless of locale
};

function dateFormatter(tz, format) {
  const key = `${tz}|${format}`;
  let f = dateFormatters.get(key);
  if (!f) {
    if (format === 'iso') {
      // en-CA happens to produce YYYY-MM-DD
      f = new Intl.DateTimeFormat('en-CA', {
        timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      });
    } else {
      const opts = DATE_FORMAT_OPTS[format] || DATE_FORMAT_OPTS.med;
      f = new Intl.DateTimeFormat(undefined, { timeZone: tz, ...opts });
    }
    dateFormatters.set(key, f);
  }
  return f;
}

export function formatDate(now, tz, format = 'med') {
  return dateFormatter(tz, format).format(now);
}

/**
 * Big-date rendering: a small "Day, Month" line above a large day number.
 * Returns { secondary, primary } strings.
 */
const bigDateFormatters = new Map();
function bigDateFormatter(tz) {
  let f = bigDateFormatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat(undefined, {
      timeZone: tz, weekday: 'short', month: 'short', day: 'numeric',
    });
    bigDateFormatters.set(tz, f);
  }
  return f;
}
export function formatBigDate(now, tz) {
  const parts = bigDateFormatter(tz).formatToParts(now);
  const weekday = parts.find(p => p.type === 'weekday')?.value || '';
  const month   = parts.find(p => p.type === 'month')?.value   || '';
  const day     = parts.find(p => p.type === 'day')?.value     || '';
  return { secondary: `${weekday}, ${month}`, primary: day };
}

/**
 * For analog rendering: hand rotation angles in degrees clockwise from 12.
 * Smoothed so the hour hand creeps along with minutes, etc. — that's how a
 * real watch reads, not a stepped quartz movement.
 */
export function clockAngles(now, tz) {
  const parts = partsToObject(timeFormatter(tz, false).formatToParts(now));
  const h = parseInt(parts.hour, 10) % 12;
  const m = parseInt(parts.minute, 10);
  const s = parseInt(parts.second, 10);
  return {
    hour:   h * 30 + m * 0.5,    // 30°/hour + 0.5°/min
    minute: m * 6  + s * 0.1,    // 6°/min   + 0.1°/sec
    second: s * 6,               // 6°/sec
  };
}

function partsToObject(parts) {
  const out = {};
  for (const p of parts) out[p.type] = p.value;
  return out;
}

export function renderClock(now, tz, settings) {
  const parts = partsToObject(
    timeFormatter(tz, settings.format === 12).formatToParts(now)
  );
  let hour = parts.hour;
  const minute = parts.minute;
  const second = parts.second;
  const dayPeriod = parts.dayPeriod || '';

  // Intl 'en-US' with hour12:false sometimes emits "24" at midnight — normalize.
  if (settings.format === 24 && hour === '24') hour = '00';

  return { hour, minute, second, dayPeriod };
}

/**
 * Start a ticker that calls `onTick(now)` every second, aligned to the next
 * full second on the wall clock. Returns a stop() function.
 */
export function startTicker(onTick) {
  let stopped = false;
  let timeout = null;

  const tick = () => {
    if (stopped) return;
    const now = new Date();
    onTick(now);
    const delay = 1000 - (Date.now() % 1000);
    timeout = setTimeout(tick, delay);
  };

  tick();

  return () => {
    stopped = true;
    if (timeout) clearTimeout(timeout);
  };
}
