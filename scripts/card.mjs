// The social card (public/card.png, 1200×630): what a shared link shows in
// Messages, Slack and the like. Drawn from a preset on the built site at
// 10:08, with the name and a line about Air Clock. Run after a build:
//   npm run build && node scripts/card.mjs [preset]
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const preset = process.argv[2] ?? 'totality';
const server = await serve(new URL('../dist/', import.meta.url).pathname);
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, colorScheme: 'dark' });
await page.clock.install({ time: new Date('2026-12-21T22:08:00') });
await page.addInitScript(() => localStorage.setItem('ac:seen', '1'));
await page.goto(`${base}?p=${preset}`);
await page.clock.runFor(4000);
await page.evaluate(() => {
  const card = document.createElement('div');
  card.innerHTML = '<b>Air Clock</b><span>The most customizable clock for any screen</span>';
  Object.assign(card.style, {
    position: 'fixed', left: '56px', bottom: '48px', zIndex: '99', display: 'grid', gap: '6px',
    font: '400 26px/1.25 "Inter Variable", sans-serif', color: '#f4f4f6', textShadow: '0 2px 18px rgb(0 0 0 / 0.6)',
  });
  card.querySelector('b').style.cssText = 'font-size: 54px; font-weight: 600; letter-spacing: -0.02em';
  document.body.append(card);
  document.querySelector('.launch')?.remove();
});
await page.waitForTimeout(500);
await page.screenshot({ path: new URL('../public/card.png', import.meta.url).pathname });
await browser.close();
server.close();
console.log(`public/card.png from ?p=${preset}`);
