/**
 * Screens stay open for weeks. This registers the offline cache (public/sw.js) and
 * reloads the page when a new deploy is live, checking every 30 minutes; not while
 * an alarm is set (html[data-keep]). Loaded a moment after the clock starts.
 */
export function watchUpdates(): () => void {
  navigator.serviceWorker?.register('/sw.js').catch(() => {});
  const poll = setInterval(async () => {
    try {
      const res = await fetch('/version.json', { cache: 'no-store' });
      const { build } = await res.json();
      if (build && build !== __BUILD_ID__ && !document.documentElement.dataset.keep) location.reload();
    } catch {}
  }, 30 * 60_000);
  return () => clearInterval(poll);
}
