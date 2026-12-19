/// <reference types="astro/client" />

/** Set at build time; the page compares it to /version.json to reload after a deploy. */
declare const __BUILD_ID__: string;
