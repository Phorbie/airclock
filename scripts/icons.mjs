// Renders the app icons (PNG) and the favicon (SVG) from the mark (brand.mjs).
//   node scripts/icons.mjs   → public/icon-192.png, icon-512.png, icon-maskable-512.png, favicon.svg,
//                              and the Android app's launcher icons (android/app/src/main/res/mipmap-*)
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dialSvg, iconSvg } from './brand.mjs';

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

// Android: a square icon for launchers before Android 8, and the adaptive
// icon's layers after (the background is a color, in res/values/colors.xml).
// The layers are 108dp; launchers show the middle 72dp through their mask, and
// keep a circle 66dp across, so the dial's ring sits at 0.6 of the layer.
const res = fileURLToPath(new URL('../android/app/src/main/res/', import.meta.url));
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(DENSITIES)) {
  await mkdir(res + `mipmap-${d}`, { recursive: true });
  for (const [name, size, svg, clear] of [
    ['ic_launcher', 48 * k, (n) => iconSvg(0.1, n, n * 0.16), true],
    ['ic_launcher_foreground', 108 * k, (n) => dialSvg(n, 0.6), true],
    ['ic_launcher_monochrome', 108 * k, (n) => dialSvg(n, 0.6, true), true],
  ]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<body style="margin:0;background:transparent">${svg(size)}</body>`);
    await page.screenshot({ path: res + `mipmap-${d}/${name}.png`, omitBackground: clear });
  }
}
await browser.close();
console.log('icons written');
