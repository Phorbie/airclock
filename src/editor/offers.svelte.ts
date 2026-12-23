/**
 * What this site offers that needs accounts, asked of the Worker once per page:
 * until they're switched on (or on a copy without the Worker) the editor doesn't
 * offer them.
 */
export const offers = $state({ calendars: false });

let asked = false;
export function askOffers() {
  if (asked) return;
  asked = true;
  fetch('/api/auth/config', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((c: { calendars?: boolean } | null) => {
      if (c?.calendars) offers.calendars = true;
    })
    .catch(() => {});
}
