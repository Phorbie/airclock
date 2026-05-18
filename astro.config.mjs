import { defineConfig } from 'astro/config';

// Air Clock is a fully static site — no SSR adapter needed.
// Cloudflare Pages serves the contents of ./dist directly.
export default defineConfig({
  site: 'https://airclock.net',
  output: 'static',
  build: {
    inlineStylesheets: 'auto',
  },
  server: {
    host: true,
  },
});
