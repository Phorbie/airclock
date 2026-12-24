// Renders the app icons (PNG) from one SVG with the browser.
//   node scripts/icons.mjs   → public/icon-192.png, icon-512.png, icon-maskable-512.png
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { iconSvg } from './brand.mjs';

const out = fileURLToPath(new URL('../public/', import.meta.url));
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, pad] of [['icon-192.png', 192, 0.12], ['icon-512.png', 512, 0.12], ['icon-maskable-512.png', 512, 0.3]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0">${iconSvg(pad, size)}</body>`);
  await page.screenshot({ path: out + name, omitBackground: false });
}
await browser.close();
console.log('icons written');
