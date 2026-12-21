<!--
  The presets page's gallery: every preset running live in its card, with
  Open and Remix (open it in the editor). Designs saved in this browser come
  first. Rendered on the server too, so names and links work without script;
  the previews start once the page runs. Arrow keys move between the links
  (lib/spatial); on a TV, where a remote has no Tab key, the first arrow
  picks the first link in view.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { PRESETS } from '../lib/presets';
  import type { Saved } from '../lib/saved';
  import Thumb from './Thumb.svelte';
  // Loaded with the page's script, so the clock's own bundle stays small.
  const spatial = import('../lib/spatial');

  let saved = $state<(Saved & { href: string })[]>([]);
  let live = $state(false);

  /** Adds ?edit to a link, keeping any #d= part after it. */
  function withEdit(link: string): string {
    const [q, h] = link.split('#');
    return '/' + (q ? q + '&edit' : '?edit') + (h ? '#' + h : '');
  }

  function remote(e: KeyboardEvent) {
    if (!e.key.startsWith('Arrow') || document.activeElement !== document.body) return;
    if (!document.documentElement.classList.contains('tv')) return;
    const inView = [...document.querySelectorAll<HTMLElement>('a[href], button')].find((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.bottom > 0 && r.top < innerHeight;
    });
    if (!inView) return;
    e.preventDefault();
    void spatial.then((m) => m.go(inView));
  }

  onMount(async () => {
    live = true;
    void spatial.then((m) => m.installArrows());
    const [{ listSaved }, { toUrl }] = await Promise.all([import('../lib/saved'), import('../lib/link')]);
    const list = listSaved();
    saved = await Promise.all(list.map(async (s) => ({ ...s, href: await toUrl(s.design) })));
  });

  async function forget(id: string) {
    const { deleteSaved } = await import('../lib/saved');
    deleteSaved(id);
    saved = saved.filter((s) => s.id !== id);
  }
</script>

<svelte:window onkeydown={remote} />

{#if saved.length}
  <h2>Your designs</h2>
  <p class="sub">Saved in this browser.</p>
  <ul class="gallery">
    {#each saved as s (s.id)}
      <li>
        <a class="shot" href={'/' + s.href} aria-label="Open {s.name}"><Thumb design={s.design} label="Preview of {s.name}" /></a>
        <div class="meta">
          <strong>{s.name}</strong>
          <span>Saved {new Date(s.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
        </div>
        <div class="actions">
          <a class="btn" href={'/' + s.href}>Open</a>
          <a class="btn" href={withEdit(s.href)}>Remix</a>
          <button class="btn quiet" onclick={() => forget(s.id)} aria-label="Delete {s.name}">Delete</button>
        </div>
      </li>
    {/each}
  </ul>
{/if}

<h2>Presets</h2>
<p class="sub">Each one is live. Open it as it is, or Remix it in the editor.</p>
<ul class="gallery presets">
  {#each PRESETS as p (p.id)}
    <li>
      <a class="shot" href="/?p={p.id}" aria-label="Open {p.name}">
        {#if live}<Thumb design={p.design} label="Preview of {p.name}" />{:else}<span class="blank"></span>{/if}
      </a>
      <div class="meta">
        <strong>{p.name}</strong>
        <span>{p.blurb}</span>
      </div>
      <div class="actions">
        <a class="btn" href="/?p={p.id}">Open</a>
        <a class="btn" href="/?p={p.id}&edit">Remix</a>
        <code>?p={p.id}</code>
      </div>
    </li>
  {/each}
</ul>

<style>
  h2 { font-size: 22px; font-weight: 500; margin: 48px 0 4px; }
  .sub { margin: 0 0 16px; color: var(--muted); }
  .gallery {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 20px;
  }
  li { display: grid; gap: 10px; align-content: start; }
  .shot {
    display: block;
    border-radius: 12px;
    overflow: hidden;
    border: 1px solid var(--faint);
    transition: border-color 150ms ease, translate 150ms ease;
  }
  .shot:hover { border-color: var(--muted); translate: 0 -2px; }
  .blank { display: block; height: 0; padding-bottom: 56.25%; background: var(--faint); opacity: 0.4; }
  .meta { display: grid; gap: 2px; }
  .meta span { color: var(--muted); font-size: 14px; }
  .actions { display: flex; align-items: center; gap: 8px; }
  .btn {
    height: 32px;
    padding: 0 14px;
    display: inline-flex;
    align-items: center;
    border-radius: 999px;
    border: 1px solid var(--faint);
    background: none;
    color: inherit;
    font: 500 14px/1 var(--ui-font);
    text-decoration: none;
    cursor: pointer;
  }
  .btn:hover { border-color: var(--muted); }
  .btn.quiet { color: var(--muted); border-color: transparent; }
  code { margin-left: auto; color: var(--muted); font-size: 13px; }
</style>
