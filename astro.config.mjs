import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';
import { writeFile } from 'node:fs/promises';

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
  integrations: [svelte(), versionFile],
  vite: {
    define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
    build: {
      sourcemap: !!process.env.SOURCEMAP,
      rollupOptions: {
        // Svelte's runtime declares no "sideEffects", so every runtime module looks
        // like a dependency of its index, and parts only the editor uses (inputs,
        // transitions) were bundled into the clock's own JS. Its client modules only
        // define functions and state; the flag and version modules, which do run
        // code on import, live outside this folder and keep their side effects.
        // Everything the clock needs at start in one chunk: fewer requests, and
        // gzip compresses one file better than ten small ones. The gallery page's
        // own components stay out of it, so the clock never loads them. The less
        // common widget types load only when a design names one.
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'display',
                tags: ['$initial'],
                test: (id) => !/[\\/]src[\\/]components[\\/](Gallery|Thumb)\.svelte|[\\/]src[\\/]lib[\\/](presets|schema-more|scenes)\.ts/.test(id),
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
