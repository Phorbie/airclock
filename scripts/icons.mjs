// Renders the app icons (PNG) and the favicon (SVG) from the mark (brand.mjs).
//   node scripts/icons.mjs   → public/icon-192.png, icon-512.png, icon-maskable-512.png, favicon.svg
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { iconSvg } from './brand.mjs';

const out = fileURLToPath(new URL('../public/', import.meta.url));
// A rounded square, so the dial reads on light and dark tab bars alike.
await writeFile(out + 'favicon.svg', iconSvg(0.06, 64, 112).replace(/\n\s*/g, '') + '\n');
const browser = await chromium.launch();
const page = await browser.newPage();
// Maskable: launchers crop to a circle 80% wide, so the dial keeps inside it.
for (const [name, size, pad] of [['icon-192.png', 192, 0.12], ['icon-512.png', 512, 0.12], ['icon-maskable-512.png', 512, 0.3]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0">${iconSvg(pad, size)}</body>`);
  await page.screenshot({ path: out + name, omitBackground: false });
}
await browser.close();
console.log('icons written');
