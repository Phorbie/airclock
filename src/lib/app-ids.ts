/**
 * The store apps Air Clock runs in, by the name each passes in ?app= (see
 * app.ts). Pure, so the head loader, the Worker's screen counts and the tests
 * share it.
 */

export const APPS = ['android', 'androidtv', 'firetv', 'vega', 'tizen', 'webos', 'ios'] as const;
export type AppId = (typeof APPS)[number];
/** Apps that run on a TV, driven by a remote. */
export const TV_APPS: readonly AppId[] = ['androidtv', 'firetv', 'vega', 'tizen', 'webos'];

export const isApp = (v: unknown): v is AppId => APPS.includes(v as AppId);

/**
 * The app a page is in, from its address and what the device remembered: ?app=
 * names one (?app=web forgets it), otherwise the remembered one stands. The head
 * loader does the same in plain ES5; this is the version the tests run.
 */
export function appFrom(search: string, remembered: string | null): AppId | null {
  const named = /[?&]app=([a-z]+)(?:&|$)/.exec(search)?.[1];
  if (named === 'web') return null;
  if (isApp(named)) return named;
  return isApp(remembered) ? remembered : null;
}
