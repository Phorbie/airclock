// Loaded with import() from pages/screens.astro, so My screens' code stays out of
// the chunk the clock loads at start.
import { mount } from 'svelte';
import ScreensPage from './ScreensPage.svelte';

export default (target: HTMLElement) => mount(ScreensPage, { target });
