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
  },
});
