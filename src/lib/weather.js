/**
 * Weather via Open-Meteo (no API key required).
 *
 * docs: https://open-meteo.com/en/docs
 * Endpoint returns current temperature + WMO weather code, which we map to a
 * short label + glyph. We poll every 10 minutes; failures are silent.
 */

// WMO codes mapped to (label, full-color emoji glyph, icon category).
// The category is used by the outline/mono icon set — multiple WMO codes
// collapse to the same SVG icon to keep the icon library small.
const WMO = {
  0:  { label: 'Clear',          glyph: '☀',  cat: 'sun' },
  1:  { label: 'Mostly Clear',   glyph: '🌤', cat: 'partly' },
  2:  { label: 'Partly Cloudy',  glyph: '⛅', cat: 'partly' },
  3:  { label: 'Overcast',       glyph: '☁',  cat: 'cloud' },
  45: { label: 'Fog',            glyph: '🌫', cat: 'fog' },
  48: { label: 'Rime Fog',       glyph: '🌫', cat: 'fog' },
  51: { label: 'Light Drizzle',  glyph: '🌦', cat: 'rain' },
  53: { label: 'Drizzle',        glyph: '🌦', cat: 'rain' },
  55: { label: 'Heavy Drizzle',  glyph: '🌧', cat: 'rain' },
  61: { label: 'Light Rain',     glyph: '🌦', cat: 'rain' },
  63: { label: 'Rain',           glyph: '🌧', cat: 'rain' },
  65: { label: 'Heavy Rain',     glyph: '🌧', cat: 'rain' },
  71: { label: 'Light Snow',     glyph: '🌨', cat: 'snow' },
  73: { label: 'Snow',           glyph: '❄',  cat: 'snow' },
  75: { label: 'Heavy Snow',     glyph: '❄',  cat: 'snow' },
  77: { label: 'Snow Grains',    glyph: '❄',  cat: 'snow' },
  80: { label: 'Showers',        glyph: '🌦', cat: 'rain' },
  81: { label: 'Showers',        glyph: '🌧', cat: 'rain' },
  82: { label: 'Heavy Showers',  glyph: '🌧', cat: 'rain' },
  85: { label: 'Snow Showers',   glyph: '🌨', cat: 'snow' },
  86: { label: 'Snow Showers',   glyph: '🌨', cat: 'snow' },
  95: { label: 'Thunderstorm',   glyph: '⛈', cat: 'thunder' },
  96: { label: 'Thunderstorm',   glyph: '⛈', cat: 'thunder' },
  99: { label: 'Thunderstorm',   glyph: '⛈', cat: 'thunder' },
};

// SVG markup for the icon library — closed shapes that render reasonably as
// either filled (mono) or stroked (outline) via CSS. 24×24 viewBox.
const SVG_ICONS = {
  sun: `<circle cx="12" cy="12" r="4.6"/>
        <circle cx="12" cy="2.5"  r="1.1"/>
        <circle cx="12" cy="21.5" r="1.1"/>
        <circle cx="2.5"  cy="12" r="1.1"/>
        <circle cx="21.5" cy="12" r="1.1"/>
        <circle cx="5.27"  cy="5.27"  r="1.1"/>
        <circle cx="18.73" cy="18.73" r="1.1"/>
        <circle cx="5.27"  cy="18.73" r="1.1"/>
        <circle cx="18.73" cy="5.27"  r="1.1"/>`,
  cloud:
    `<path d="M 6 18 C 3.2 18 1.5 16 1.5 14 C 1.5 12 3 10 5.5 10 C 5.8 7 8.5 5 12 5 C 15.5 5 18 7.5 18.5 10.5 C 20.7 10.5 22.5 12 22.5 14 C 22.5 16 21 18 18.5 18 Z"/>`,
  partly:
    `<circle cx="8" cy="7" r="2.8"/>
     <circle cx="8" cy="1.3" r="0.7"/>
     <circle cx="2.3" cy="7" r="0.7"/>
     <circle cx="3.8" cy="2.8" r="0.7"/>
     <circle cx="12.2" cy="2.8" r="0.7"/>
     <circle cx="3.8" cy="11.2" r="0.7"/>
     <path d="M 8 21 C 5.2 21 3.5 19.5 3.5 17.5 C 3.5 15.7 4.8 14.3 6.8 14.3 C 7.3 12 10 11 13 11.2 C 15.5 11.2 17.3 12.7 17.8 14.3 C 19.7 14.3 21.5 15.7 21.5 17.5 C 21.5 19.5 20 21 17.5 21 Z"/>`,
  fog:
    `<rect x="3"  y="6"  width="18" height="1.8" rx="0.9"/>
     <rect x="5"  y="11" width="14" height="1.8" rx="0.9"/>
     <rect x="3"  y="16" width="18" height="1.8" rx="0.9"/>`,
  rain:
    `<path d="M 6 13 C 3.2 13 1.5 11 1.5 9 C 1.5 7 3 5 5.5 5 C 5.8 2 8.5 0.5 12 0.5 C 15.5 0.5 18 3 18.5 6 C 20.7 6 22.5 7.5 22.5 9.5 C 22.5 11.5 21 13 18.5 13 Z"/>
     <ellipse cx="7"    cy="17" rx="0.7" ry="2"/>
     <ellipse cx="12"   cy="17" rx="0.7" ry="2"/>
     <ellipse cx="17"   cy="17" rx="0.7" ry="2"/>
     <ellipse cx="9.5"  cy="21" rx="0.7" ry="2"/>
     <ellipse cx="14.5" cy="21" rx="0.7" ry="2"/>`,
  snow:
    `<path d="M 6 13 C 3.2 13 1.5 11 1.5 9 C 1.5 7 3 5 5.5 5 C 5.8 2 8.5 0.5 12 0.5 C 15.5 0.5 18 3 18.5 6 C 20.7 6 22.5 7.5 22.5 9.5 C 22.5 11.5 21 13 18.5 13 Z"/>
     <circle cx="6"  cy="17" r="1.1"/>
     <circle cx="12" cy="17" r="1.1"/>
     <circle cx="18" cy="17" r="1.1"/>
     <circle cx="9"  cy="21" r="1.1"/>
     <circle cx="15" cy="21" r="1.1"/>`,
  thunder:
    `<path d="M 6 13 C 3.2 13 1.5 11 1.5 9 C 1.5 7 3 5 5.5 5 C 5.8 2 8.5 0.5 12 0.5 C 15.5 0.5 18 3 18.5 6 C 20.7 6 22.5 7.5 22.5 9.5 C 22.5 11.5 21 13 18.5 13 Z"/>
     <polygon points="13.2,14 9.5,18.6 12.4,18.6 10.8,23 14.8,17.4 12,17.4 13.2,14"/>`,
};

export function weatherSvg(cat) {
  const body = SVG_ICONS[cat] || SVG_ICONS.cloud;
  return `<svg class="weather-svg" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}

export function weatherEmojiGlyph(g, style) {
  // U+FE0E = text presentation (mono); U+FE0F = emoji presentation (color).
  // Strip any existing variation selector, then append the chosen one.
  const bare = g.replace(/[︎️]/g, '');
  return bare + (style === 'mono' ? '︎' : '️');
}

function describe(code) {
  return WMO[code] || { label: '—', glyph: '·', cat: 'cloud' };
}

export async function fetchWeather({ lat, lon }, units = 'c') {
  const tempUnit = units === 'f' ? 'fahrenheit' : 'celsius';
  // `daily=sunrise,sunset&timezone=auto` returns today's sunrise/sunset as
  // ISO strings already shifted into the location's local timezone.
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&daily=sunrise,sunset&temperature_unit=${tempUnit}&timezone=auto`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`weather http ${res.status}`);
  const json = await res.json();
  const c = json.current || {};
  const d = describe(c.weather_code);
  const daily = json.daily || {};
  return {
    temperature: typeof c.temperature_2m === 'number' ? Math.round(c.temperature_2m) : null,
    unit: units === 'f' ? '°F' : '°C',
    label: d.label,
    glyph: d.glyph,
    cat: d.cat,
    sunrise: daily.sunrise?.[0] || null,
    sunset:  daily.sunset?.[0]  || null,
  };
}

/**
 * Poll weather on an interval. Returns a stop() function. The callback is
 * invoked with (weather, error). On error, `weather` is null.
 */
export function startWeatherPoll(location, units, onUpdate, intervalMs = 10 * 60 * 1000) {
  let stopped = false;
  let timer = null;

  const run = async () => {
    if (stopped) return;
    try {
      const w = await fetchWeather(location, units);
      if (!stopped) onUpdate(w, null);
    } catch (err) {
      if (!stopped) onUpdate(null, err);
    }
    if (!stopped) timer = setTimeout(run, intervalMs);
  };

  run();

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}
