/**
 * Weather through airclock.net, end to end, against the Worker running on this
 * machine (wrangler dev, which also serves dist/). Small stand-ins for MET Norway,
 * OpenWeather and Open-Meteo run here too (MET_BASE, OWM_BASE and OPEN_METEO_BASE,
 * honored only with ALLOW_PRIVATE=1), so no request leaves the machine.
 *
 *   npm run build && node scripts/weather.mjs
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : '  ' + detail}`);
  if (!ok) failed++;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function freePort() {
  const s = createServer();
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const { port } = s.address();
  await new Promise((r) => s.close(r));
  return port;
}

// ---------------------------------------------------------------- the stand-ins

const HOUR = 3600_000;
const seen = { met: [], ow: [], forecast: [], air: [], om: 0 };
/** Places each stand-in refuses, as "lat,lon". */
const metDown = new Set(['10.5,10.5']);
const owDown = new Set(['20.5,20.5']);
const LAST_MODIFIED = new Date(Date.now() - HOUR).toUTCString();

/** Like MET: chances of rain only in the Nordics. */
function metBody(nordic) {
  const start = Math.floor(Date.now() / HOUR) * HOUR;
  const steps = [];
  for (let h = 0; h < 60; h++) {
    steps.push({
      time: new Date(start + h * HOUR).toISOString().replace('.000', ''),
      data: {
        instant: { details: { air_temperature: 6 + h / 10, relative_humidity: 60, wind_speed: 3, wind_from_direction: 200, ultraviolet_index_clear_sky: 0.5 } },
        next_1_hours: { summary: { symbol_code: h < 3 ? 'partlycloudy_day' : 'lightrain' }, details: { precipitation_amount: h < 3 ? 0 : 0.4, ...(nordic && { probability_of_precipitation: h < 3 ? 5 : 55 }) } },
        next_6_hours: { summary: { symbol_code: 'rain' }, details: { air_temperature_max: 12, air_temperature_min: 4, ...(nordic && { probability_of_precipitation: 60 }) } },
      },
    });
  }
  for (let t = start + 60 * HOUR; t < start + 9 * 24 * HOUR; t += 6 * HOUR) {
    steps.push({
      time: new Date(t).toISOString().replace('.000', ''),
      data: { instant: { details: { air_temperature: 5 } }, next_6_hours: { summary: { symbol_code: 'heavysnow' }, details: { air_temperature_max: 7, air_temperature_min: -2, ...(nordic && { probability_of_precipitation: 80 }) } } },
    });
  }
  return { type: 'Feature', properties: { meta: { updated_at: new Date().toISOString() }, timeseries: steps } };
}

const sendJson = (res, status, body, headers = {}) => res.writeHead(status, { 'content-type': 'application/json', ...headers }).end(JSON.stringify(body));
const stand = createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const place = `${u.searchParams.get('lat') ?? u.searchParams.get('latitude')},${u.searchParams.get('lon') ?? u.searchParams.get('longitude')}`;
  if (u.pathname === '/met') {
    seen.met.push({ place, ua: req.headers['user-agent'] ?? '', since: req.headers['if-modified-since'] ?? '' });
    if (metDown.has(place)) return sendJson(res, 500, {});
    if (req.headers['if-modified-since'] === LAST_MODIFIED) return res.writeHead(304).end();
    return sendJson(res, 200, metBody(Number(u.searchParams.get('lat')) > 54), { 'last-modified': LAST_MODIFIED });
  }
  if (u.pathname === '/owm/weather') {
    seen.ow.push({ place, key: u.searchParams.get('appid') });
    if (owDown.has(place) || u.searchParams.get('appid') !== 'test-key') return sendJson(res, 500, {});
    return sendJson(res, 200, { weather: [{ id: 501 }], main: { temp: 9.6, feels_like: 7.2, humidity: 70 }, wind: { speed: 5, deg: 240 } });
  }
  if (u.pathname === '/owm/forecast') {
    seen.forecast.push({ place });
    // Three-hour steps from the next whole three hours, each 30% likely to rain.
    const first = Math.ceil(Date.now() / (3 * HOUR)) * 3 * HOUR;
    return sendJson(res, 200, { list: Array.from({ length: 40 }, (_, n) => ({ dt: (first + n * 3 * HOUR) / 1000, pop: 0.3, main: { temp: 1 } })) });
  }
  if (u.pathname === '/owm/air_pollution') {
    seen.air.push({ place });
    return sendJson(res, 200, { list: [{ components: { pm2_5: 12, pm10: 20, o3: 60, no2: 15, so2: 2, co: 300 } }] });
  }
  if (u.pathname === '/om') {
    seen.om++;
    const days = [0, 1, 2].map((n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10));
    return sendJson(res, 200, {
      current: { temperature_2m: 8.1, apparent_temperature: 6, weather_code: 63, is_day: 1, wind_speed_10m: 15, wind_direction_10m: 230 },
      daily: { time: days, weather_code: [63, 61, 3], temperature_2m_max: [11, 13, 9], temperature_2m_min: [4, 5, 2], precipitation_probability_max: [70, 50, 10] },
    });
  }
  res.writeHead(404).end();
});
await new Promise((r) => stand.listen(0, '127.0.0.1', r));
const standBase = `http://127.0.0.1:${stand.address().port}`;

// ---------------------------------------------------------------- the Worker

const port = await freePort();
const base = `http://localhost:${port}`;
const state = mkdtempSync(join(tmpdir(), 'airclock-weather-'));
const wrangler = spawn(
  'npx',
  ['wrangler', 'dev', '--port', String(port), '--log-level', 'warn', '--persist-to', state, '--test-scheduled',
    '--var', 'ALLOW_PRIVATE:1', '--var', `MET_BASE:${standBase}/met`, '--var', `OWM_BASE:${standBase}/owm`,
    '--var', `OPEN_METEO_BASE:${standBase}/om`, '--var', 'OPENWEATHER_KEY:test-key', '--var', 'STATS_KEY:test-stats'],
  { env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' }, stdio: ['ignore', 'inherit', 'inherit'], detached: true },
);
const stop = () => {
  try {
    process.kill(-wrangler.pid, 'SIGTERM');
  } catch {}
  stand.close();
  setTimeout(() => rmSync(state, { recursive: true, force: true }), 500).unref();
};
for (let i = 0; i < 60; i++) {
  try {
    if ((await fetch(base + '/api/weather')).status === 400) break;
  } catch {}
  await wait(500);
}

const get = async (path) => {
  const res = await fetch(base + path);
  let body = null;
  try {
    body = await res.json();
  } catch {}
  return { status: res.status, body, cache: res.headers.get('cache-control') };
};

let browser;
try {
  // ------------------------------------------------------------ the forecast
  const ny = await get('/api/weather?lat=40.7128&lon=-74.0061&tz=America/New_York');
  const r = ny.body ?? {};
  check('a forecast comes back in the shape screens read', ny.status === 200 && r.current && r.hourly && r.daily, JSON.stringify(ny).slice(0, 300));
  check('the place is rounded to about 1 km before anyone else sees it', seen.met[0]?.place === '40.71,-74.01' && seen.ow[0]?.place === '40.71,-74.01', JSON.stringify(seen.met[0]));
  check('MET is told who is asking', /AirClock/.test(seen.met[0]?.ua) && /hello@airclock\.net/.test(seen.met[0]?.ua), seen.met[0]?.ua);
  check('now comes from OpenWeather', r.now_from === 'openweather' && r.current?.temperature_2m === 9.6 && r.current?.weather_code === 63 && r.current?.wind_speed_10m === 18, JSON.stringify(r.current));
  check('24 hours from this hour, in the place’s time', r.hourly?.time?.length === 24 && r.hourly.time[0].endsWith(':00') && [-4, -5].includes(r.utc_offset_seconds / 3600), JSON.stringify(r.hourly?.time?.slice(0, 2)));
  check('8 days, with highs, lows, rain and the sun', r.daily?.time?.length === 8 && r.daily.temperature_2m_max.every((n) => typeof n === 'number') && /T0[5-8]:\d\d$/.test(r.daily.sunrise[0]) && /T1[6-9]:\d\d$/.test(r.daily.sunset[0]), JSON.stringify(r.daily).slice(0, 300));
  check('the days after MET’s hourly steps read its six-hour steps', r.daily?.weather_code?.at(-1) === 75 && r.daily.temperature_2m_min.at(-1) === -2, JSON.stringify(r.daily?.weather_code));
  check('outside the Nordics the chance of rain comes from OpenWeather', r.hourly?.precipitation_probability?.every((c) => c === 30) && r.daily?.precipitation_probability_max?.[1] === 30 && r.daily.precipitation_probability_max[7] === null, JSON.stringify([r.hourly?.precipitation_probability, r.daily?.precipitation_probability_max]));
  const oslo = await get('/api/weather?lat=59.91&lon=10.75&tz=Europe/Oslo');
  check('in the Nordics it comes from MET, without asking OpenWeather’s forecast', oslo.body?.hourly?.precipitation_probability?.[5] === 55 && !seen.forecast.some((f) => f.place === '59.91,10.75'), JSON.stringify(oslo.body?.hourly?.precipitation_probability));
  check('screens may keep it 5 minutes', ny.cache === 'private, max-age=300', ny.cache);

  const near = await get('/api/weather?lat=40.711&lon=-74.0059&tz=America/New_York&units=f');
  const atNy = (list) => list.filter((x) => x.place === '40.71,-74.01').length;
  check('a screen nearby shares the same answers', atNy(seen.met) === 1 && atNy(seen.ow) === 1 && atNy(seen.forecast) === 1, `${atNy(seen.met)} MET, ${atNy(seen.ow)} OpenWeather, ${atNy(seen.forecast)} forecasts`);
  check('Fahrenheit when asked', near.body?.current?.temperature_2m === 49.3, JSON.stringify(near.body?.current));

  // ------------------------------------------------------------ when sources fail
  const noMet = await get('/api/weather?lat=10.5&lon=10.5&tz=Africa/Lagos');
  check('without MET there is no forecast, and the screen keeps its last one', noMet.status === 502 && /Try again/.test(noMet.body?.error ?? ''), JSON.stringify(noMet));
  const noOw = await get('/api/weather?lat=20.5&lon=20.5&tz=Africa/Cairo');
  check('without OpenWeather, now comes from MET', noOw.status === 200 && noOw.body?.now_from === 'met' && noOw.body.current.temperature_2m === 6 && noOw.body.current.weather_code === 2, JSON.stringify(noOw.body?.current));

  check('a place is needed', (await get('/api/weather?tz=UTC')).status === 400);
  check('a real time zone is needed', (await get('/api/weather?lat=1&lon=1&tz=Mars/Olympus')).status === 400);
  check('only GET', (await fetch(base + '/api/weather?lat=1&lon=1', { method: 'POST' })).status === 405);

  // ------------------------------------------------------------ air
  const air = await get('/api/weather/air?lat=40.7128&lon=-74.0061');
  check('air quality on both scales', air.status === 200 && air.body?.current?.us_aqi === 56 && air.body.current.european_aqi === 24, JSON.stringify(air.body));
  await get('/api/weather/air?lat=40.7101&lon=-74.0099');
  check('air quality is shared nearby too', seen.air.length === 1, String(seen.air.length));

  // ------------------------------------------------------------ the comparison
  const fired = await fetch(base + '/cdn-cgi/handler/scheduled?cron=17+*+*+*+*');
  check('the hourly comparison runs', fired.ok, String(fired.status));
  let report;
  for (let i = 0; i < 40; i++) {
    report = await (await fetch(base + '/api/stats', { headers: { authorization: 'Bearer test-stats' } })).json();
    if (report.weather?.compare?.cities?.length === 15) break;
    await wait(250);
  }
  const wx = report?.weather;
  check('it asks Open-Meteo about 15 cities', seen.om === 15, String(seen.om));
  check('and keeps both answers for each', wx?.compare?.cities?.length === 15 && wx.compare.all?.hours === 15, JSON.stringify(wx?.compare?.all));
  check('how far apart they are', wx?.compare?.all?.tempAbs === 1.5 && wx.compare.all.sameSky === 1 && wx.compare.all.hiAbs > 0, JSON.stringify(wx?.compare?.all));
  const calls = Object.fromEntries((wx?.calls ?? []).map((c) => [c.source, c.month]));
  check('calls to each source are counted', calls.met >= 16 && calls.openweather >= 16 && calls['openweather-forecast'] >= 10 && calls['openweather-air'] === 1 && calls['open-meteo'] === 15, JSON.stringify(calls));

  // ------------------------------------------------------------ screens
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const outside = [];
  await page.route('https://*.open-meteo.com/**', (route) => {
    outside.push(route.request().url());
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ current: { temperature_2m: 31, weather_code: 0, is_day: 1 }, daily: {} }) });
  });
  await page.goto(base + '/?w=tokyo&lg=0');
  await page.locator('.weather .temp').first().waitFor({ timeout: 15000 });
  check('screens ask Open-Meteo until the switch', outside.length > 0 && /31/.test(await page.locator('.weather .temp').first().innerText()), outside.join(' '));

  outside.length = 0;
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (k.startsWith('ac:wx:')) localStorage.removeItem(k);
    localStorage.setItem('ac:wx-from', 'airclock');
  });
  const asked = [];
  page.on('request', (q) => q.url().includes('/api/weather') && asked.push(q.url()));
  await page.reload();
  await page.locator('.weather .temp').first().waitFor({ timeout: 15000 });
  const shown = await page.locator('.weather .temp').first().innerText();
  check('a device switched to ours asks airclock.net, with the place’s time zone', asked.some((u) => /\/api\/weather\?lat=35\.\d+&lon=139\.\d+&tz=Asia%2FTokyo/.test(u)) && outside.length === 0, asked.join(' ') + ' | ' + outside.join(' '));
  // 9.6 °C from the stand-in, in Fahrenheit for an American browser.
  check('and shows our reading', /^49°/.test(shown) && asked.some((u) => u.endsWith('&units=f')), shown);

  const stats = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await stats.goto(base + '/stats');
  await stats.getByLabel('Stats key').fill('test-stats');
  await stats.getByRole('button', { name: 'Show stats' }).click();
  await stats.getByRole('heading', { name: 'Ours beside Open-Meteo' }).waitFor({ timeout: 10000 });
  const rows = await stats.locator('.wide tbody tr').count();
  check('the stats page shows the comparison, city by city', rows === 15, String(rows));
  check('and OpenWeather’s allowance', /of 1,000,000/.test(await stats.locator('.allow').innerText()));
  if (process.env.SHOTS) await stats.screenshot({ path: 'screens/stats-weather.png', fullPage: true });
} catch (e) {
  check('the run finished', false, e.stack ?? String(e));
} finally {
  await browser?.close();
  stop();
}

console.log(failed ? `\n${failed} check(s) failed` : '\nAll good');
process.exit(failed ? 1 : 0);
