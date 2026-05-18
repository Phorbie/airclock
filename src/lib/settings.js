/**
 * Air Clock URL settings.
 *
 * Every param has a short single-letter alias so URLs stay easy to type. Both
 * forms parse; if both appear, the short form wins (it's what panel-edits
 * write into the URL).
 *
 *   long       short   values                                        default
 *   tz         z       comma-list of IANA zones or CITY_ALIASES keys browser tz
 *   label      l       comma-list of strings                         derived from tz
 *   labelStyle ls      "full" | "code"                               full ("New York" vs "EST")
 *   face       fc      "digital" | "analog" | "linear"               digital
 *   analogDial    ad   "0" | "1"                                     1   (outer circle)
 *   analogNumerals an  "0" | "1"                                     0   (1–12 numerals)
 *   analogArrows  aa   "0" | "1"                                     0   (arrow-tipped hands)
 *   analogSecond  as   "0" | "1"                                     0   (second hand)
 *   secondAnim    sa   "tick" | "sweep"                              tick
 *   linearNumerals ln  "0" | "1"                                     0   (linear time labels)
 *   linearTicks   lt   "0" | "1"                                     1   (tick marks on bars)
 *   linearDot     lds  "circle" | "line" | "triangle" | "diamond" | "none"   circle
 *   linearDotSize ldz  "xs" | "s" | "m" | "l" | "xl"                 m   (indicator size)
 *   linearFull    lfw  "0" | "1"                                     0   (full-width bars)
 *   format     h       "12" | "24"                                   12   (digital only)
 *   seconds    s       "0" | "1"                                     0
 *   date       d       "0" | "1"                                     1   (corner date)
 *   dateFormat df      "short" | "med" | "long" | "iso"              med
 *   datePos    dp      "tl" | "tr" | "bl" | "br" | "under" | "right" tr
 *   size       sz      "xs" | "s" | "m" | "l" | "xl"                 m   (time)
 *   dateSize   ds      "xs" | "s" | "m" | "l" | "xl"                 m   (date)
 *   globalSize gs      "xs" | "s" | "m" | "l" | "xl"                 m   (master multiplier)
 *   meridian   mer     "0" | "1"                                     1   (AM/PM in 12h mode)
 *   weatherIcon  wi    "0" | "1"                                     1
 *   weatherStyle wst   "color" | "mono" | "outline"                  color
 *   weatherCondition wc "0" | "1"                                    1
 *   weatherSize  ws    "xs" | "s" | "m" | "l" | "xl"                 m
 *   weatherPos   wp    "tl" | "tr" | "bl" | "br"                     br
 *   weatherSun   wsn   "0" | "1"                                     0   (sunrise/sunset line)
 *   bigWeatherIcon bwi "0" | "1"                                     0
 *   bigWeatherTemp bwt "0" | "1"                                     0
 *   bigDate      bd    "0" | "1"                                     0
 *   weather    w       "1" | "auto" | "lat,lon"                      off
 *   units      u       "c" | "f"                                     f
 *   font       f       "sans" | "mono" | "serif" | "display"         sans
 *   theme      t       "dark" | "light" | "auto"                     auto
 *   fg         fg      hex without #                                 from theme
 *   bg         bg      hex without #                                 from theme
 *   accent     ac      hex without #                                 from theme (muted)
 *   kiosk      k       "0" | "1"                                     0
 *   blink      b       "0" | "1"                                     0  (opt-in)
 *   logo       lg      "0" | "1"                                     1
 *   layout     ly      "auto" | "row" | "column" | "grid"            auto
 *
 * The schema is intentionally small and stable. New params are additive and
 * must keep older URLs working.
 */

export const FONTS = {
  sans:    { family: "'Inter', system-ui, sans-serif",          stylesheet: 'https://fonts.googleapis.com/css2?family=Inter:wght@200;400;700&display=swap' },
  mono:    { family: "'JetBrains Mono', ui-monospace, monospace", stylesheet: 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@200;400;700&display=swap' },
  serif:   { family: "'EB Garamond', Georgia, serif",            stylesheet: 'https://fonts.googleapis.com/css2?family=EB+Garamond:wght@400;500;700&display=swap' },
  display: { family: "'Space Grotesk', system-ui, sans-serif",   stylesheet: 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;500;700&display=swap' },
};

export const THEMES = {
  dark:  { fg: '#eaeaea', bg: '#0b0b0d', muted: '#7a7a82' },
  light: { fg: '#1a1a1c', bg: '#f5f5f3', muted: '#8a8a90' },
};

// long -> short. Used by both the parser (to check both) and by the panel
// when it serializes settings back into a URL.
export const PARAM_ALIASES = {
  tz: 'z', label: 'l', labelStyle: 'ls', face: 'fc',
  analogDial: 'ad', analogNumerals: 'an', analogArrows: 'aa',
  analogSecond: 'as', secondAnim: 'sa',
  linearNumerals: 'ln', linearTicks: 'lt', linearDot: 'lds', linearDotSize: 'ldz', linearFull: 'lfw',
  format: 'h', seconds: 's', date: 'd',
  dateFormat: 'df', datePos: 'dp',
  weather: 'w', units: 'u', font: 'f', theme: 't',
  fg: 'fg', bg: 'bg', accent: 'ac', kiosk: 'k', blink: 'b', logo: 'lg',
  layout: 'ly', size: 'sz', dateSize: 'ds', globalSize: 'gs',
  meridian: 'mer',
  weatherIcon: 'wi', weatherStyle: 'wst', weatherCondition: 'wc', weatherSize: 'ws', weatherPos: 'wp',
  weatherSun: 'wsn',
  bigWeatherIcon: 'bwi', bigWeatherTemp: 'bwt', bigDate: 'bd',
};

export const DATE_FORMATS = ['short', 'med', 'long', 'iso'];
export const DATE_POSITIONS = ['tl', 'tr', 'bl', 'br', 'under', 'right'];
export const CORNER_POSITIONS = ['tl', 'tr', 'bl', 'br'];
export const SIZES = ['xs', 's', 'm', 'l', 'xl'];
export const SIZE_SCALE = { xs: 0.6, s: 0.8, m: 1.0, l: 1.25, xl: 1.5 };

// Common-city shortcuts. Lowercase keys; matched case-insensitively. Picked
// for "things you'd plausibly type by hand" — not an exhaustive gazetteer.
export const CITY_ALIASES = {
  nyc: 'America/New_York',         ny: 'America/New_York',
  newyork: 'America/New_York',     'new_york': 'America/New_York',
  la: 'America/Los_Angeles',       losangeles: 'America/Los_Angeles',
  sf: 'America/Los_Angeles',       sanfrancisco: 'America/Los_Angeles',
  chicago: 'America/Chicago',      chi: 'America/Chicago',
  denver: 'America/Denver',
  phoenix: 'America/Phoenix',
  toronto: 'America/Toronto',
  mexico: 'America/Mexico_City',   mexicocity: 'America/Mexico_City',
  saopaulo: 'America/Sao_Paulo',   sao_paulo: 'America/Sao_Paulo',
  london: 'Europe/London',         lon: 'Europe/London',
  paris: 'Europe/Paris',
  berlin: 'Europe/Berlin',
  madrid: 'Europe/Madrid',
  rome: 'Europe/Rome',
  amsterdam: 'Europe/Amsterdam',   ams: 'Europe/Amsterdam',
  zurich: 'Europe/Zurich',
  stockholm: 'Europe/Stockholm',
  istanbul: 'Europe/Istanbul',
  moscow: 'Europe/Moscow',
  dubai: 'Asia/Dubai',
  mumbai: 'Asia/Kolkata',          delhi: 'Asia/Kolkata',
  bangalore: 'Asia/Kolkata',       blr: 'Asia/Kolkata',
  bangkok: 'Asia/Bangkok',
  singapore: 'Asia/Singapore',     sg: 'Asia/Singapore',
  hongkong: 'Asia/Hong_Kong',      hk: 'Asia/Hong_Kong',
  shanghai: 'Asia/Shanghai',
  beijing: 'Asia/Shanghai',
  tokyo: 'Asia/Tokyo',             tyo: 'Asia/Tokyo',
  seoul: 'Asia/Seoul',
  sydney: 'Australia/Sydney',      syd: 'Australia/Sydney',
  melbourne: 'Australia/Melbourne',
  auckland: 'Pacific/Auckland',    nz: 'Pacific/Auckland',
  honolulu: 'Pacific/Honolulu',    hi: 'Pacific/Honolulu',
  utc: 'UTC', gmt: 'UTC',
};

const HEX_RE = /^[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/;

function parseHex(v) {
  if (!v) return null;
  v = v.replace(/^#/, '');
  return HEX_RE.test(v) ? '#' + v : null;
}

function parseList(v) {
  if (!v) return [];
  return v.split(',').map(s => s.trim()).filter(Boolean);
}

function parseBool(v, dflt) {
  if (v === undefined || v === null || v === '') return dflt;
  return v === '1' || v === 'true' || v === 'yes' || v === 'on';
}

function parseLatLon(v) {
  if (!v) return null;
  const parts = v.split(',').map(s => parseFloat(s));
  if (parts.length !== 2 || parts.some(n => Number.isNaN(n))) return null;
  const [lat, lon] = parts;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

// Read a param under either its long or short name. Short wins when both set.
function pick(p, longName) {
  const short = PARAM_ALIASES[longName];
  const sv = short && p.get(short);
  if (sv !== null && sv !== undefined && sv !== '') return sv;
  return p.get(longName);
}

function resolveZone(name) {
  // City alias (case-insensitive, ignoring spaces/dashes) or raw IANA passthrough.
  const key = name.toLowerCase().replace(/[\s-]/g, '');
  return CITY_ALIASES[key] || name;
}

export function defaultLabelFor(tz, style = 'full') {
  if (style === 'code') {
    // Intl returns "EST", "JST", "GMT", "PDT", etc. for `timeZoneName: 'short'`.
    // Fallback to the city-name if Intl gives a numeric offset instead.
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: tz, timeZoneName: 'short',
      }).formatToParts(new Date());
      const v = parts.find(p => p.type === 'timeZoneName')?.value;
      if (v && !/^GMT[+-]/.test(v)) return v;
    } catch (_) { /* fall through to full */ }
  }
  // "America/New_York" -> "New York"
  const tail = tz.split('/').pop() || tz;
  return tail.replace(/_/g, ' ');
}

/**
 * Parse a "weather" param. Returns:
 *   { mode: 'off' }                 — not set
 *   { mode: 'auto' }                — use geolocation
 *   { mode: 'fixed', lat, lon }     — explicit coords
 */
function parseWeather(v) {
  if (v === null || v === undefined || v === '') return { mode: 'off' };
  if (v === '0' || v === 'off' || v === 'false' || v === 'no') return { mode: 'off' };
  if (v === '1' || v === 'auto' || v === 'on' || v === 'true' || v === 'yes' || v === 'here') {
    return { mode: 'auto' };
  }
  const coords = parseLatLon(v);
  if (coords) return { mode: 'fixed', ...coords };
  return { mode: 'off' };
}

export function parseSettings(search = (typeof location !== 'undefined' ? location.search : '')) {
  const p = new URLSearchParams(search);
  const browserTz = (typeof Intl !== 'undefined')
    ? Intl.DateTimeFormat().resolvedOptions().timeZone
    : 'UTC';

  const rawTz = parseList(pick(p, 'tz'));
  const tz = rawTz.map(resolveZone);
  if (tz.length === 0) tz.push(browserTz);

  const labelStyleRaw = (pick(p, 'labelStyle') || 'full').toLowerCase();
  const labelStyle = labelStyleRaw === 'code' ? 'code' : 'full';

  const labelsRaw = parseList(pick(p, 'label'));
  const labels = tz.map((z, i) => labelsRaw[i] ?? defaultLabelFor(z, labelStyle));

  const fontKey = pick(p, 'font') || 'sans';
  const themeKey = pick(p, 'theme') || 'auto';
  const layoutKey = pick(p, 'layout') || 'auto';
  const dateFormatKey = pick(p, 'dateFormat') || 'med';
  const datePosKey = pick(p, 'datePos') || 'tr';
  const sizeKey = pick(p, 'size') || 'm';
  const dateSizeKey = pick(p, 'dateSize') || 'm';
  const globalSizeKey = pick(p, 'globalSize') || 'm';
  const weatherSizeKey = pick(p, 'weatherSize') || 'm';
  const weatherPosKey = pick(p, 'weatherPos') || 'br';
  const weatherStyleRaw = (pick(p, 'weatherStyle') || 'color').toLowerCase();
  const weatherStyle = ['color', 'mono', 'outline'].includes(weatherStyleRaw) ? weatherStyleRaw : 'color';

  const faceRaw = (pick(p, 'face') || 'digital').toLowerCase();
  const face = ['analog', 'linear'].includes(faceRaw) ? faceRaw : 'digital';
  const secondAnimRaw = (pick(p, 'secondAnim') || 'tick').toLowerCase();
  const secondAnim = secondAnimRaw === 'sweep' ? 'sweep' : 'tick';

  return {
    timezones: tz,
    labels,
    labelStyle,
    face,
    analogDial: parseBool(pick(p, 'analogDial'), true),
    analogNumerals: parseBool(pick(p, 'analogNumerals'), false),
    analogArrows: parseBool(pick(p, 'analogArrows'), false),
    analogSecond: parseBool(pick(p, 'analogSecond'), false),
    secondAnim,
    linearNumerals: parseBool(pick(p, 'linearNumerals'), false),
    linearTicks: parseBool(pick(p, 'linearTicks'), true),
    linearDot: (() => {
      const v = (pick(p, 'linearDot') || 'circle').toLowerCase();
      return ['circle', 'line', 'triangle', 'diamond', 'none'].includes(v) ? v : 'circle';
    })(),
    linearDotSize: (() => {
      const v = pick(p, 'linearDotSize') || 'm';
      return SIZES.includes(v) ? v : 'm';
    })(),
    linearFull: parseBool(pick(p, 'linearFull'), false),
    format: pick(p, 'format') === '24' ? 24 : 12,
    showSeconds: parseBool(pick(p, 'seconds'), false),
    showDate: parseBool(pick(p, 'date'), true),
    dateFormat: DATE_FORMATS.includes(dateFormatKey) ? dateFormatKey : 'med',
    datePos: DATE_POSITIONS.includes(datePosKey) ? datePosKey : 'tr',
    size: SIZES.includes(sizeKey) ? sizeKey : 'm',
    dateSize: SIZES.includes(dateSizeKey) ? dateSizeKey : 'm',
    globalSize: SIZES.includes(globalSizeKey) ? globalSizeKey : 'm',
    meridian: parseBool(pick(p, 'meridian'), true),
    weatherIcon: parseBool(pick(p, 'weatherIcon'), true),
    weatherCondition: parseBool(pick(p, 'weatherCondition'), true),
    weatherSize: SIZES.includes(weatherSizeKey) ? weatherSizeKey : 'm',
    weatherPos: CORNER_POSITIONS.includes(weatherPosKey) ? weatherPosKey : 'br',
    weatherStyle,
    weatherSun: parseBool(pick(p, 'weatherSun'), false),
    bigWeatherIcon: parseBool(pick(p, 'bigWeatherIcon'), false),
    bigWeatherTemp: parseBool(pick(p, 'bigWeatherTemp'), false),
    bigDate: parseBool(pick(p, 'bigDate'), false),
    weather: parseWeather(pick(p, 'weather')),
    units: (pick(p, 'units') || 'f').toLowerCase() === 'c' ? 'c' : 'f',
    font: FONTS[fontKey] ? fontKey : 'sans',
    theme: ['dark', 'light', 'auto'].includes(themeKey) ? themeKey : 'auto',
    fg: parseHex(pick(p, 'fg')),
    bg: parseHex(pick(p, 'bg')),
    accent: parseHex(pick(p, 'accent')),
    kiosk: parseBool(pick(p, 'kiosk'), false),
    blink: parseBool(pick(p, 'blink'), false),
    showLogo: parseBool(pick(p, 'logo'), true),
    layout: ['auto', 'row', 'column', 'grid'].includes(layoutKey) ? layoutKey : 'auto',
  };
}

/**
 * Resolve theme="auto" against the browser's color-scheme preference, then
 * apply any fg/bg overrides on top.
 */
export function resolveTheme(settings) {
  let base;
  if (settings.theme === 'auto') {
    const prefersDark = typeof matchMedia !== 'undefined'
      && matchMedia('(prefers-color-scheme: dark)').matches;
    base = prefersDark ? THEMES.dark : THEMES.light;
  } else {
    base = THEMES[settings.theme];
  }
  return {
    fg: settings.fg || base.fg,
    bg: settings.bg || base.bg,
    muted: base.muted,
    accent: settings.accent || base.muted,
  };
}

/**
 * Serialize a settings object back into a query string using the short
 * aliases. Only emits params that differ from defaults, so URLs stay terse.
 *
 * `weatherRaw` is the original string the user typed (e.g. "auto" or "40,−74"),
 * which we can't recover from the parsed structured form alone.
 */
export function serializeSettings(s, weatherRaw) {
  const out = new URLSearchParams();
  const browserTz = (typeof Intl !== 'undefined')
    ? Intl.DateTimeFormat().resolvedOptions().timeZone
    : 'UTC';

  const tz = s.timezones || [];
  const isDefaultTz = tz.length === 1 && tz[0] === browserTz;
  if (!isDefaultTz)  out.set('z', tz.join(','));

  const labelsAreDefault = tz.every((z, i) => (s.labels?.[i] ?? defaultLabelFor(z, s.labelStyle)) === defaultLabelFor(z, s.labelStyle));
  if (!labelsAreDefault && s.labels?.length) out.set('l', s.labels.join(','));
  if (s.labelStyle && s.labelStyle !== 'full') out.set('ls', s.labelStyle);
  if (s.face && s.face !== 'digital')         out.set('fc', s.face);
  if (s.analogDial === false)                 out.set('ad', '0');
  if (s.analogNumerals)                       out.set('an', '1');
  if (s.analogArrows)                         out.set('aa', '1');
  if (s.analogSecond)                         out.set('as', '1');
  if (s.secondAnim && s.secondAnim !== 'tick') out.set('sa', s.secondAnim);
  if (s.linearNumerals)                       out.set('ln', '1');
  if (s.linearTicks === false)                out.set('lt', '0');
  if (s.linearDot && s.linearDot !== 'circle') out.set('lds', s.linearDot);
  if (s.linearDotSize && s.linearDotSize !== 'm') out.set('ldz', s.linearDotSize);
  if (s.linearFull)                           out.set('lfw', '1');

  if (s.format === 24)            out.set('h', '24');
  if (s.showSeconds === true)     out.set('s', '1');
  if (s.showDate === false)       out.set('d', '0');
  if (s.dateFormat && s.dateFormat !== 'med')  out.set('df', s.dateFormat);
  if (s.datePos && s.datePos !== 'tr')          out.set('dp', s.datePos);

  if (weatherRaw)                 out.set('w', weatherRaw);
  if (s.units === 'c')            out.set('u', 'c');

  if (s.font && s.font !== 'sans')      out.set('f', s.font);
  if (s.theme && s.theme !== 'auto')    out.set('t', s.theme);
  if (s.fg)                              out.set('fg', s.fg.replace(/^#/, ''));
  if (s.bg)                              out.set('bg', s.bg.replace(/^#/, ''));
  if (s.accent)                          out.set('ac', s.accent.replace(/^#/, ''));
  if (s.kiosk)                           out.set('k', '1');
  if (s.blink)                           out.set('b', '1');
  if (s.showLogo === false)              out.set('lg', '0');
  if (s.layout && s.layout !== 'auto')   out.set('ly', s.layout);
  if (s.size && s.size !== 'm')          out.set('sz', s.size);
  if (s.dateSize && s.dateSize !== 'm')  out.set('ds', s.dateSize);
  if (s.globalSize && s.globalSize !== 'm') out.set('gs', s.globalSize);
  if (s.meridian === false)              out.set('mer', '0');
  if (s.weatherIcon === false)           out.set('wi', '0');
  if (s.weatherCondition === false)      out.set('wc', '0');
  if (s.weatherSize && s.weatherSize !== 'm')  out.set('ws', s.weatherSize);
  if (s.weatherPos && s.weatherPos !== 'br')   out.set('wp', s.weatherPos);
  if (s.weatherStyle && s.weatherStyle !== 'color') out.set('wst', s.weatherStyle);
  if (s.weatherSun)                out.set('wsn', '1');
  if (s.bigWeatherIcon)            out.set('bwi', '1');
  if (s.bigWeatherTemp)            out.set('bwt', '1');
  if (s.bigDate)                   out.set('bd', '1');

  const qs = out.toString();
  return qs ? '?' + qs : '';
}
