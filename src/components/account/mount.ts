// Loaded with import() from pages/account.astro, so the account page's code (and
// the passkey library) stays out of the chunk the clock loads at start.
import { mount } from 'svelte';
import AccountPage from './AccountPage.svelte';

export default (target: HTMLElement) => mount(AccountPage, { target });
