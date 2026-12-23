/**
 * The editor, driven like a person would: builds three world clocks
 * from the default clock on a laptop (mouse and keyboard) and on a phone
 * (taps only), then checks undo, drag, resize, contrast and saving.
 *
 *   node scripts/editor.mjs           checks only
 *   SHOTS=1 node scripts/editor.mjs   also saves screenshots to screens/editor/
 */
import { inflateRawSync } from 'node:zlib';
import { chromium, devices } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const server = await serve(root);
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();

let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : '  ' + detail}`);
  if (!ok) failed++;
};

async function open(options) {
  const context = await browser.newContext({ locale: 'en-US', timezoneId: 'America/New_York', serviceWorkers: 'block', ...options });
  // Past the start screen (smoke.mjs checks it).
  await context.addInitScript(() => localStorage.setItem('ac:seen', '1'));
  // No network in tests: places come from the bundled cities and this server's /places files.
  await context.route('https://api.open-meteo.com/**', (r) =>
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ current: { temperature_2m: 3, weather_code: 2, is_day: 0 }, daily: {} }) }),
  );
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(base, { waitUntil: 'networkidle' });
  return { context, page, errors };
}

const shots = fileURLToPath(new URL('../screens/editor/', import.meta.url));
if (process.env.SHOTS) await mkdir(shots, { recursive: true });
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: shots + name + '.png' });

const link = (page) => page.evaluate(() => location.search + location.hash);
const settle = (page) => page.waitForTimeout(350); // the address bar follows edits after 250 ms
/** Widgets lie under the editor's overlay: press where one is, as a person would. */
async function pressWidget(page, n, tap = false) {
  const b = await page.locator('.screen [data-wid]').nth(n).boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  if (tap) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}
async function pickCity(page, name, tap) {
  const box = page.getByRole('combobox');
  if (!(await box.count())) await page.getByRole('button', { name: /^Time zone:/ }).click();
  await box.fill(name);
  await page.waitForTimeout(150);
  if (tap) await page.getByRole('option').first().tap();
  else await page.keyboard.press('Enter');
}

// --- Laptop: three world clocks from the default clock ---------------------
{
  const { context, page, errors } = await open({ viewport: { width: 1366, height: 820 } });
  const started = Date.now();
  await page.keyboard.press('e');
  await page.locator('aside.panel').waitFor();
  await pressWidget(page, 2); // the clock
  await pickCity(page, 'new york');
  await page.getByRole('radio', { name: 'Code' }).click();
  await page.getByRole('radiogroup', { name: 'Date' }).getByRole('radio', { name: 'Below' }).click();
  await page.keyboard.press('Control+d');
  await pickCity(page, 'london');
  await page.keyboard.press('Control+d');
  await pickCity(page, 'tokyo');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Date/ }).click(); // the date widget, from the list
  await page.keyboard.press('Delete');
  await settle(page);
  const ms = Date.now() - started;
  const built = await link(page);
  const three = async () => (await page.locator('.screen .widget.clock').count()) === 3 && (await page.locator('.screen .widget.date').count()) === 0;
  check('laptop: default clock → three cities in codes, no date widget', await three(), built);
  console.log(`  (scripted: 11 steps, ${ms} ms)`);
  await shot(page, 'laptop-world');

  await page.keyboard.press('Control+z');
  await settle(page);
  check('undo brings the date back', (await page.locator('.screen .widget.date').count()) === 1);
  await page.keyboard.press('Control+Shift+z');
  await settle(page);
  check('redo removes it again', (await link(page)) === built, await link(page));

  // A town too small for the bundled cities comes from airclock.net's own list.
  const asked = [];
  page.on('request', (q) => q.url().includes('/places/') && asked.push(new URL(q.url()).pathname));
  const first = await page.locator('.screen .widget.clock').first().boundingBox();
  await page.mouse.click(first.x + first.width / 2, first.y + first.height / 2);
  const box = page.getByRole('combobox');
  if (!(await box.count())) await page.getByRole('button', { name: /^Time zone:/ }).click();
  await box.fill('Bozeman');
  const town = page.getByRole('option', { name: /Bozeman/ }).first();
  await town.waitFor({ timeout: 5000 }).catch(() => {});
  check('a small town is found from the first letters, with its state', /Montana, United States/.test(await town.innerText().catch(() => '')) && asked.join() === '/places/bo.json', asked.join(' '));
  await page.keyboard.press('Enter');
  await settle(page);
  const zoneButton = await page.getByRole('button', { name: /^Time zone:/ }).first().getAttribute('aria-label').catch(() => null)
    ?? (await page.getByRole('button', { name: /^Time zone:/ }).first().innerText().catch(() => ''));
  check('and becomes the clock’s place', /Bozeman/.test(zoneButton) && (await link(page)) !== built, zoneButton);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  await settle(page);
  check('undo puts the city back', (await link(page)) === built, await link(page));

  // Drag the logo from the top left to the bottom right.
  const logo = await page.locator('.screen .widget.logo').boundingBox();
  const screen = await page.locator('.screen').boundingBox();
  await page.mouse.move(logo.x + logo.width / 2, logo.y + logo.height / 2);
  await page.mouse.down();
  await page.mouse.move(screen.x + screen.width - 60, screen.y + screen.height - 40, { steps: 10 });
  await shot(page, 'laptop-drag');
  check('dragging shows the drop zones', (await page.locator('.zone').count()) === 9);
  await page.mouse.up();
  await settle(page);
  check('dropping moves the logo to the bottom right', (await page.locator('.screen .br .widget.logo').count()) === 1);

  // Arrow keys move the selected widget; the wheel resizes it.
  await page.keyboard.press('ArrowLeft');
  await settle(page);
  check('← moves it to the bottom center', (await page.locator('.screen .bc .widget.logo').count()) === 1);
  const before = (await page.locator('.screen .widget.logo').boundingBox()).width;
  const lb = await page.locator('.screen .widget.logo').boundingBox();
  await page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2);
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -60);
  await settle(page);
  const after = (await page.locator('.screen .widget.logo').boundingBox()).width;
  check('scrolling up over it makes it bigger', after > before * 1.3, `${before} → ${after}`);

  // Colors: a background too close to the text gets a warning, and Fix fixes it.
  await page.keyboard.press('Escape');
  await page.getByRole('group', { name: 'Background' }).getByRole('button', { name: '#0d1b2a' }).click();
  await page.getByRole('group', { name: 'Text' }).getByRole('button', { name: '#1a1a1c' }).click();
  const warned = await page.getByRole('status').filter({ hasText: 'Low contrast' }).count();
  if (warned) await page.getByRole('button', { name: 'Fix' }).click();
  check('low contrast is flagged and fixed', warned === 1 && (await page.getByRole('status').filter({ hasText: 'Low contrast' }).count()) === 0);

  // Share and save.
  await page.getByRole('button', { name: 'Share' }).click();
  await page.getByRole('img', { name: 'QR code of the link' }).waitFor({ timeout: 5000 }).catch(() => {});
  await shot(page, 'laptop-share');
  check('share shows a QR code', (await page.getByRole('img', { name: 'QR code of the link' }).count()) === 1);
  await page.getByLabel('Save to my designs').fill('Office wall');
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  check('saving confirms', (await page.getByText('Saved as “Office wall”').count()) === 1);
  await page.keyboard.press('Escape');
  check('the saved design leads Start from', (await page.locator('.start-name').first().textContent()) === 'Office wall');
  check('Save beside Share shows it is saved', (await page.locator('.bar button[aria-pressed="true"]', { hasText: 'Saved' }).count()) === 1);
  await page.getByRole('button', { name: 'Done' }).click();
  check('Done closes the editor', (await page.locator('aside.panel').count()) === 0);
  check('laptop: no console errors', errors.length === 0, errors.join(' | '));
  await context.close();
}

// --- Phone: the same, with taps ----------------------------------------------
{
  const { context, page, errors } = await open({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  const started = Date.now();
  await page.touchscreen.tap(200, 300);
  await page.getByRole('button', { name: 'Customize this clock' }).tap();
  await page.locator('aside.panel').waitFor();
  await page.waitForTimeout(300);
  await pressWidget(page, 2, true);
  await pickCity(page, 'new york', true);
  await page.getByRole('radio', { name: 'Code' }).tap();
  await page.getByRole('radiogroup', { name: 'Date' }).getByRole('radio', { name: 'Below' }).tap();
  await page.getByRole('button', { name: 'Duplicate' }).tap();
  await pickCity(page, 'london', true);
  await page.getByRole('button', { name: 'Duplicate' }).tap();
  await pickCity(page, 'tokyo', true);
  await page.getByRole('button', { name: 'Back to the whole design' }).tap();
  await page.getByRole('button', { name: /^Date/ }).tap();
  await page.getByRole('button', { name: 'Delete' }).tap();
  await settle(page);
  check('phone: default clock → three cities, no date widget', (await page.locator('.screen .widget.clock').count()) === 3 && (await page.locator('.screen .widget.date').count()) === 0, await link(page));
  console.log(`  (scripted: 13 taps, ${Date.now() - started} ms)`);
  await shot(page, 'phone-world');
  const clocks = await page.locator('.screen .widget.clock').evaluateAll((ws) => ws.map((w) => w.getBoundingClientRect().bottom));
  const sheet = await page.locator('aside.panel').boundingBox();
  check('phone: all three clocks stay above the sheet', clocks.length === 3 && clocks.every((b) => b <= sheet.y + 1), JSON.stringify({ clocks, top: sheet.y }));
  check('phone: no console errors', errors.length === 0, errors.join(' | '));
  await context.close();
}

// --- Free layout: switch, drag, resize, keys, line up, undo, back to Auto ----
{
  const { context, page, errors } = await open({ viewport: { width: 1440, height: 900 } });
  await page.goto(base + '?p=analog-world', { waitUntil: 'networkidle' });
  const centers = () =>
    page.locator('.screen [data-wid]').evaluateAll((ns) =>
      Object.fromEntries(ns.map((n) => { const r = n.getBoundingClientRect(); return [n.dataset.wid, [r.x + r.width / 2, r.y + r.height / 2]]; })),
    );
  const design = async () => {
    const m = /d=([A-Za-z0-9_-]+)/.exec(await page.evaluate(() => location.hash));
    return m ? JSON.parse(inflateRawSync(Buffer.from(m[1], 'base64url')).toString()) : null;
  };
  const boxOfClock = async (i = 0) => (await design())?.widgets.filter((w) => w.type === 'clock')[i]?.box;
  /** The clock's box once the link has caught up with an edit (it follows after 250 ms, later on a busy machine). */
  const boxWhen = async (ok) => {
    let box;
    for (let t = 0; t < 30; t++) {
      box = await boxOfClock();
      if (ok(box)) break;
      await page.waitForTimeout(100);
    }
    return box;
  };
  const changed = (from) => boxWhen((b) => JSON.stringify(b) !== JSON.stringify(from));
  await page.keyboard.press('e');
  await page.waitForSelector('aside.panel');
  await page.waitForTimeout(800); // the clock makes room for the panel
  const before = await centers();
  await page.locator('[role=radiogroup][aria-label="Layout"] [data-v=free]').click();
  await page.waitForSelector('.screen .free');
  await page.waitForTimeout(600);
  const after = await centers();
  const drift = Math.max(...Object.keys(before).map((id) => Math.hypot(before[id][0] - after[id]?.[0], before[id][1] - after[id]?.[1])));
  check('free: switching keeps every widget about where it was', drift < 60, `moved up to ${Math.round(drift)}px`);
  const start = await boxOfClock();
  check('free: every widget has a box in the link', (await design())?.widgets.every((w) => Array.isArray(w.box)), JSON.stringify(await design()));

  const clock = await page.locator('.screen .widget.clock').first().boundingBox();
  const [cx, cy] = [clock.x + clock.width / 2, clock.y + clock.height / 2];
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(cx + i * 11, cy + i * 7);
  check('free: dragging shows the grid', (await page.locator('.overlay .grid').count()) === 1);
  await page.mouse.up();
  const moved = await changed(start);
  check('free: dragging moves the box by whole cells', moved && moved[0] > start[0] && moved[2] === start[2] && Number.isInteger(moved[0]), JSON.stringify([start, moved]));

  const se = await page.locator('.overlay .handle.se').boundingBox();
  await page.mouse.move(se.x + se.width / 2, se.y + se.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(se.x + se.width / 2 - i * 12, se.y + se.height / 2 - i * 6);
  await page.mouse.up();
  const sized = await changed(moved);
  check('free: the corner handle resizes it', sized && sized[2] < moved[2] && sized[0] === moved[0], JSON.stringify([moved, sized]));

  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  const keyed = await boxWhen((b) => b[0] === sized[0] + 1 && b[3] === sized[3] + 1);
  check('free: arrows move it a cell, Shift and an arrow resize it', keyed[0] === sized[0] + 1 && keyed[3] === sized[3] + 1, JSON.stringify([sized, keyed]));

  await page.getByRole('button', { name: 'Center', exact: true }).click();
  const centred = await changed(keyed);
  check('free: Center lines it up in the middle', Math.abs(centred[0] * 2 + centred[2] - 24) <= 1, JSON.stringify(centred));

  for (let i = 0; i < 4; i++) await page.keyboard.press('Control+z');
  const undone = await boxWhen((b) => JSON.stringify(b) === JSON.stringify(start));
  check('free: undo goes back one drag at a time', JSON.stringify(undone) === JSON.stringify(start), JSON.stringify([start, undone]));

  // A new widget lands in a free spot.
  await page.getByRole('button', { name: 'Back to the whole design' }).click();
  const count = (await design()).widgets.length;
  await page.getByRole('button', { name: /^Add/ }).first().click().catch(() => {});
  const text = page.getByRole('button', { name: /^Text/ }).first();
  if (await text.count()) await text.click();
  await settle(page);
  // The link catches up after 250 ms, later on a busy machine.
  let d = await design();
  for (let t = 0; t < 30 && d.widgets.length === count; t++) {
    await page.waitForTimeout(100);
    d = await design();
  }
  const added = d.widgets.length === count + 1 ? d.widgets.at(-1) : null;
  const overlap = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
  check('free: a new widget gets a box of its own', !!added?.box && !d.widgets.slice(0, -1).some((w) => overlap(w.box, added.box)), JSON.stringify(added));
  await shot(page, 'free');
  if (added) await page.keyboard.press('Control+z');
  await settle(page);

  await page.keyboard.press('Escape');
  await page.locator('[role=radiogroup][aria-label="Layout"] [data-v=auto]').click();
  await settle(page);
  check('free: Auto puts everything back as it was', (await link(page)) === '?p=analog-world', await link(page));
  check('free: no console errors', errors.length === 0, errors.join(' | '));
  await context.close();
}

// --- Ways to tell time: faces in families, a guide, options that follow the face ----
{
  const { context, page, errors } = await open({ viewport: { width: 1440, height: 900 } });
  await page.goto(base + '?p=minimal', { waitUntil: 'networkidle' });
  await page.keyboard.press('e');
  await page.waitForSelector('aside.panel');
  await page.waitForTimeout(800);
  await pressWidget(page, (await page.locator('.screen [data-wid]').count()) - 1);
  const faces = page.locator('[role=radiogroup][aria-label="Face"]');
  await faces.waitFor();
  const families = await faces.locator('.family').allTextContents();
  check('tell: the face picker shows the faces in five families', families.includes('Ways to tell time') && families.includes('Old ways and machines') && families.length === 5, families.join(', '));
  await faces.locator('[data-v=linear]').click();
  await settle(page);
  check('tell: a picture face explains how to read it', /Reads to the minute/.test((await page.locator('.guide').textContent()) ?? ''));
  const labels = async () => (await page.locator('aside.panel [role=radiogroup]').evaluateAll((ns) => ns.map((n) => n.getAttribute('aria-label'))));
  check('tell: Linear offers how it is drawn', (await labels()).includes('Drawn as'), (await labels()).join(', '));
  await page.locator('[role=radiogroup][aria-label="Drawn as"] [data-v=liquid]').click();
  await settle(page);
  check('tell: liquid has no shape to bend', !(await labels()).includes('Shape'), (await labels()).join(', '));
  check('tell: the face draws as liquid', (await page.locator('.screen svg.linear.liquid').count()) === 1);
  await faces.locator('[data-v=chroma]').click();
  await settle(page);
  check('tell: Chroma offers the whole screen, and no seconds', (await labels()).includes('Color') && !(await page.getByText('Seconds', { exact: true }).count()));
  check('tell: the link keeps the face', /fc=chroma|d=/.test(await link(page)), await link(page));
  await page.getByRole('switch', { name: /^Hex code/ }).click();
  await settle(page);
  check('tell: Chroma with its hex code shows the code and offers seconds', (await page.locator('.screen .hex').count()) === 1 && (await page.getByText('Seconds', { exact: true }).count()) > 0);
  check('tell: the guide follows the hex code', /#104207/.test((await page.locator('.guide').textContent()) ?? ''));
  await faces.locator('[data-v=decimal]').click();
  await settle(page);
  check('math: Decimal offers what to count', (await labels()).includes('Count'), (await labels()).join(', '));
  await page.locator('[role=radiogroup][aria-label="Count"] [data-v=decimal]').click();
  await settle(page);
  check('math: the guide follows the option', /French decimal time/.test((await page.locator('.guide').textContent()) ?? ''));
  check('math: the face counts in decimal hours', /^\d:\d\d/.test(((await page.locator('.screen .decimal .value').first().textContent()) ?? '').trim()));
  await faces.locator('[data-v=equation]').click();
  await settle(page);
  check('math: Equation offers how hard, and no seconds', (await labels()).includes('Sums') && !(await page.getByText('Seconds', { exact: true }).count()));
  check('math: the face writes two sums', (await page.locator('.screen .equation .sum').count()) === 2);
  await faces.locator('[data-v=oldhours]').click();
  await settle(page);
  check('fantasy: Old hours offers whose hours', (await labels()).includes('Hours of'), (await labels()).join(', '));
  await page.locator('[role=radiogroup][aria-label="Hours of"] [data-v=temple]').click();
  await settle(page);
  check('fantasy: the guide follows the option', /Edo/.test((await page.locator('.guide').textContent()) ?? ''));
  check('fantasy: the face names the temple hour', /^[\u4e00-\u9fff]$/.test(((await page.locator('.screen .oldhours .kanji.big').first().textContent()) ?? '').trim()));
  await faces.locator('[data-v=sundial]').click();
  await settle(page);
  check('geometry: Sundial offers its hour lines, and no seconds', (await labels()).includes('Hour lines') && !(await page.getByText('Seconds', { exact: true }).count()));
  check('geometry: the face draws a dial', (await page.locator('.screen svg.sundial').count()) === 1);
  await faces.locator('[data-v=numerals]').click();
  await settle(page);
  check('math: Numerals keeps seconds', (await page.getByText('Seconds', { exact: true }).count()) > 0);
  await faces.locator('[data-v=polygon]').click();
  await settle(page);
  check('geometry: Polygon offers corners or petals', (await labels()).includes('Shape'), (await labels()).join(', '));
  await page.locator('[role=radiogroup][aria-label="Shape"] [data-v=petals]').click();
  await settle(page);
  check('geometry: petals draw the rose, and the guide follows', (await page.locator('.screen svg.rose').count()) === 1 && /petal for each hour/.test((await page.locator('.guide').textContent()) ?? ''));
  await faces.locator('[data-v=sand]').click();
  await settle(page);
  check('physics: Sand offers where the sand goes, and no seconds', (await labels()).includes('Sand') && !(await page.getByText('Seconds', { exact: true }).count()), (await labels()).join(', '));
  check('physics: the sand is drawn in the digits', (await page.locator('.screen .sand canvas.near').count()) === 1);
  await page.locator('[role=radiogroup][aria-label="Sand"] [data-v=screen]').click();
  await settle(page);
  check('physics: whole-screen sand covers the stage behind the widgets', (await page.locator('.screen .stage[data-bleed=sand] > .bleed canvas').count()) === 1);
  await faces.locator('[data-v=movement]').click();
  await settle(page);
  check('physics: leaving Sand takes its layer away', (await page.locator('.screen .stage[data-bleed]').count()) === 0 && (await page.locator('.screen .bleed').count()) === 0);
  check('physics: Movement draws the train', (await page.locator('.screen svg.movement .wheel').count()) >= 5);
  check('tell: no console errors', errors.length === 0, errors.join(' | '));
  await context.close();
}

await browser.close();
server.close();
console.log(failed ? `\n${failed} failed` : '\nall good');
process.exit(failed ? 1 : 0);
