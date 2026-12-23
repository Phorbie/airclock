import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';
import { writeFile } from 'node:fs/promises';
import legacy from './src/legacy/build.mjs';

// One id per build. The display polls /version.json and reloads itself when a
// new deploy is live, so a kiosk left running for weeks still picks up fixes.
const BUILD_ID = Date.now().toString(36);

const versionFile = {
  name: 'air-clock-version',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      await writeFile(new URL('version.json', dir), JSON.stringify({ build: BUILD_ID }));
    },
  },
};

export default defineConfig({
  site: 'https://airclock.net',
  output: 'static',
  integrations: [svelte(), versionFile, legacy()],
  vite: {
    define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
    build: {
      sourcemap: !!process.env.SOURCEMAP,
      // Old screens matter here: wall-mounted iPads stuck on iOS 12 and 15, and smart TVs
      // whose browsers run Chromium 69 to 108. Syntax is lowered to what they parse
      // (private fields, ?., ??=) and Lightning CSS lowers what it can; the rest is
      // in src/legacy, loaded only by browsers that need it.
      target: ['chrome69', 'safari12', 'firefox68'],
      rollupOptions: {
        // Svelte's runtime declares no "sideEffects", so every runtime module looks
        // like a dependency of its index, and parts only the editor uses (inputs,
        // transitions) were bundled into the clock's own JS. Its client modules only
        // define functions and state; the flag and version modules, which do run
        // code on import, live outside this folder and keep their side effects.
        // Everything the clock needs at start in one chunk: fewer requests, and
        // gzip compresses one file better than ten small ones. The gallery page's
        // own components and the pairing, stats, account and screens pages' scripts stay out
        // of it: anything in this chunk runs on every page, so a new page with its
        // own script must be added to the list below. The less
        // common widget types, and the options of the faces that tell time as
        // pictures, load only when a design names one.
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'display',
                tags: ['$initial'],
                test: (id) => !/[\\/]src[\\/]components[\\/](Gallery|Thumb)\.svelte|[\\/]src[\\/]lib[\\/](presets|schema-more|schema-faces|schema-ui|scenes|pair)\.ts|[\\/]src[\\/]pages[\\/](pair|stats|account|screens)\.astro/.test(id),
              },
            ],
          },
        },
        treeshake: {
          moduleSideEffects: (id) => !/[\\/]node_modules[\\/]svelte[\\/]src[\\/]internal[\\/]client[\\/]/.test(id),
        },
      },
    },
  },
});
