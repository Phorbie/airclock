// Loaded with import() from pages/stats.astro, so the stats page's code stays out
// of the chunk the clock loads at start (see codeSplitting in astro.config.mjs).
import { mount } from 'svelte';
import StatsPage from './StatsPage.svelte';

export default (target: HTMLElement) => mount(StatsPage, { target });
