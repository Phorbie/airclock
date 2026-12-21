/** Views of the widgets declared in schema-more.ts, each loaded the first time a design shows one. */
import type { Component } from 'svelte';

const LOADERS: Record<string, () => Promise<{ default: Component<any> }>> = {
  countdown: () => import('./Countdown.svelte'),
  timer: () => import('./Timer.svelte'),
  text: () => import('./Text.svelte'),
  calendar: () => import('./Calendar.svelte'),
  timeline: () => import('./Timeline.svelte'),
  sky: () => import('./Sky.svelte'),
  solar: () => import('./Solar.svelte'),
  moon: () => import('./Moon.svelte'),
  earth: () => import('./Earth.svelte'),
  events: () => import('./Events.svelte'),
};

const loaded = new Map<string, Promise<Component<any>>>();

/** The same promise every time for a type, so a widget does not reload when its options change. */
export function moreView(type: string): Promise<Component<any>> | null {
  if (!LOADERS[type]) return null;
  let p = loaded.get(type);
  if (!p) loaded.set(type, (p = LOADERS[type]().then((m) => m.default)));
  return p;
}
