/**
 * Air Clock inside a store app (Android, Fire TV, Samsung, LG, iPhone). Each app
 * shows airclock.net itself, opened with ?app= and its platform, so every face
 * and fix reaches the apps the moment it reaches the site, and the offline cache
 * keeps the clock running without a connection. The head loader
 * (legacy/loader.ts) remembers the platform on the device and marks <html> with
 * class "app" and data-app; the TV apps also get html.tv.
 *
 * In an app the page hides what stores forbid or don't need there: the Support
 * link (a payment outside the store), Add to Home Screen tips, and the
 * fullscreen button (the app already fills the screen). Anything marked
 * class="web-only" goes too.
 *
 * The page and the app talk through one small bridge: the page posts JSON
 * messages, and each app receives them its own way (Android's injected
 * AirClockApp.post, iOS's message handler "airclock", Vega's React Native
 * WebView). The messages:
 *   { t: 'awake', on: true | false }   keep the screen on, or let it sleep
 *
 * The other way, an app calls into the page:
 *   AirClock.back()   Back was pressed: closes what is open and returns true, or
 *                     returns false when nothing was, and the app goes back a
 *                     page or leaves (lib/spatial.ts). Missing on a page that has
 *                     nothing to close.
 *
 * The design lives in the address (lib/link.ts), so an app reopens the clock's
 * last address to bring back the last design.
 */

import { isApp, type AppId } from './app-ids';

export { APPS, TV_APPS, appFrom, isApp, type AppId } from './app-ids';

/** The app this page is in, as the head loader marked it, or null on the web. */
export function currentApp(): AppId | null {
  if (typeof document === 'undefined') return null;
  const v = document.documentElement.getAttribute('data-app');
  return isApp(v) ? v : null;
}

export type AppMessage = { t: 'awake'; on: boolean };

type Bridges = {
  AirClockApp?: { post?(json: string): void };
  webkit?: { messageHandlers?: { airclock?: { postMessage(json: string): void } } };
  ReactNativeWebView?: { postMessage(json: string): void };
};

function bridge(w: Bridges): ((json: string) => void) | null {
  if (typeof w.AirClockApp?.post === 'function') return (j) => w.AirClockApp!.post!(j);
  const ios = w.webkit?.messageHandlers?.airclock;
  if (ios) return (j) => ios.postMessage(j);
  if (typeof w.ReactNativeWebView?.postMessage === 'function') return (j) => w.ReactNativeWebView!.postMessage(j);
  return null;
}

/** Whether the app around this page listens. */
export const hasBridge = (w: Bridges = globalThis as Bridges) => !!bridge(w);

/** Tells the app around this page something; false when there is no app to tell. */
export function tellApp(msg: AppMessage, w: Bridges = globalThis as Bridges): boolean {
  const send = bridge(w);
  if (!send) return false;
  try {
    send(JSON.stringify(msg));
    return true;
  } catch {
    return false;
  }
}
