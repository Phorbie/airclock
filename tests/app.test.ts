import { describe, expect, it, vi } from 'vitest';
import { APPS, TV_APPS, appFrom, tellApp, hasBridge } from '../src/lib/app';
import { LOADER } from '../src/legacy/loader';

describe('store apps', () => {
  it('reads the app from the address, then from what the device remembered', () => {
    expect(appFrom('?app=androidtv', null)).toBe('androidtv');
    expect(appFrom('?p=desk&app=ios', 'firetv')).toBe('ios');
    expect(appFrom('', 'tizen')).toBe('tizen');
    expect(appFrom('?app=web', 'tizen')).toBe(null);
    expect(appFrom('?app=fridge', 'webos')).toBe('webos');
    expect(appFrom('?app=fridge', null)).toBe(null);
    expect(appFrom('', 'fridge')).toBe(null);
    expect(appFrom('?apps=ios', null)).toBe(null);
  });

  it('lists every TV app among the apps', () => {
    for (const a of TV_APPS) expect(APPS).toContain(a);
    expect(TV_APPS).not.toContain('android');
    expect(TV_APPS).not.toContain('ios');
  });

  it('tells whichever app is around the page, as JSON', () => {
    const android = { AirClockApp: { post: vi.fn() } };
    expect(tellApp({ t: 'awake', on: true }, android)).toBe(true);
    expect(android.AirClockApp.post).toHaveBeenCalledWith('{"t":"awake","on":true}');

    const ios = { webkit: { messageHandlers: { airclock: { postMessage: vi.fn() } } } };
    expect(tellApp({ t: 'awake', on: false }, ios)).toBe(true);
    expect(ios.webkit.messageHandlers.airclock.postMessage).toHaveBeenCalledWith('{"t":"awake","on":false}');

    const vega = { ReactNativeWebView: { postMessage: vi.fn() } };
    expect(hasBridge(vega)).toBe(true);
    expect(tellApp({ t: 'awake', on: true }, vega)).toBe(true);
    expect(vega.ReactNativeWebView.postMessage).toHaveBeenCalledOnce();

    expect(hasBridge({})).toBe(false);
    expect(tellApp({ t: 'awake', on: true }, {})).toBe(false);
    expect(tellApp({ t: 'awake', on: true }, { AirClockApp: { post: () => { throw new Error('gone'); } } })).toBe(false);
  });
});

/** Runs the head loader against a pretend page: the address, what's stored, and the browser's name. */
function load(search: string, stored: Record<string, string> = {}, ua = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140') {
  const store = new Map(Object.entries(stored));
  const classes = new Set<string>();
  const attrs = new Map<string, string>();
  const root = { classList: { add: (c: string) => classes.add(c) }, setAttribute: (k: string, v: string) => attrs.set(k, v) };
  const localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  const matchMedia = () => ({ matches: false });
  const window = { localStorage, matchMedia, CSS: { supports: () => true }, OffscreenCanvas: class {} };
  const run = new Function('document', 'window', 'location', 'navigator', 'matchMedia', 'CSS', LOADER);
  run({ documentElement: root }, window, { search }, { userAgent: ua }, matchMedia, window.CSS);
  return { classes, app: attrs.get('data-app') ?? null, stored: Object.fromEntries(store) };
}

describe('the head loader', () => {
  it('marks a store app and remembers it', () => {
    const phone = load('?app=android');
    expect(phone.classes.has('app')).toBe(true);
    expect(phone.classes.has('tv')).toBe(false);
    expect(phone.app).toBe('android');
    expect(phone.stored['ac:app']).toBe('android');

    const later = load('', { 'ac:app': 'android' });
    expect(later.app).toBe('android');
  });

  it('gives TV apps the TV interface, unless ?tv=0 said otherwise', () => {
    expect(load('?app=firetv').classes.has('tv')).toBe(true);
    expect(load('?app=webos&tv=0').classes.has('tv')).toBe(false);
  });

  it('forgets the app with ?app=web, and ignores names it doesn’t know', () => {
    const web = load('?app=web', { 'ac:app': 'ios' });
    expect(web.classes.has('app')).toBe(false);
    expect(web.stored['ac:app']).toBeUndefined();

    const odd = load('?app=fridge');
    expect(odd.classes.has('app')).toBe(false);
    expect(odd.stored['ac:app']).toBeUndefined();
    expect(load('', { 'ac:app': 'fridge' }).app).toBe(null);
  });

  it('leaves a plain browser alone', () => {
    const plain = load('?p=desk');
    expect(plain.classes.size).toBe(0);
    expect(load('', {}, 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0)').classes.has('tv')).toBe(true);
  });
});
