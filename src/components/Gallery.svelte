<!--
  The presets page's gallery: every preset running live in its card, with
  Open and Remix (open it in the editor), in sections by kind. Designs saved
  in this browser come first. Rendered on the server too, so names and links work without script;
  the previews start once the page runs. Arrow keys move between the links
  (lib/spatial); on a TV, where a remote has no Tab key, the first arrow
  picks the first link in view.
-->
<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { GROUPS, presetById } from '../lib/presets';
  import type { Saved } from '../lib/saved';
  import Thumb from './Thumb.svelte';
  // Loaded with the page's script, so the clock's own bundle stays small.
  const spatial = import('../lib/spatial');

  let saved = $state<(Saved & { href: string })[]>([]);
  let inAccount = $state(false);
  let stop: (() => void) | undefined;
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
    const [{ listSaved, onSavedChange, syncSaved, syncedAccount }, { toUrl }] = await Promise.all([import('../lib/saved'), import('../lib/link')]);
    const show = async () => {
      const list = listSaved();
      inAccount = !!syncedAccount();
      saved = await Promise.all(list.map(async (s) => ({ ...s, href: await toUrl(s.design) })));
    };
    await show();
    // Signed in: the account's designs, from every browser signed in to it.
    stop = onSavedChange(() => void show());
    void syncSaved();
  });
  onDestroy(() => stop?.());

  async function forget(id: string) {
    const { deleteSaved } = await import('../lib/saved');
    deleteSaved(id);
    saved = saved.filter((s) => s.id !== id);
  }
</script>

<svelte:window onkeydown={remote} />

{#if saved.length}
  <h2>Your designs</h2>
  <p class="sub">{inAccount ? 'Saved in your account, on every browser you sign in on.' : 'Saved in this browser.'}</p>
  <ul class="gallery">
    {#each saved as s (s.id)}
      <li>
        <a class="shot" href={'/' + s.href} tabindex="-1" aria-hidden="true"><Thumb design={s.design} /></a>
        <div class="meta">
          <strong>{s.name}</strong>
          <span>Saved {new Date(s.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
        </div>
        <div class="actions">
          <a class="btn" href={'/' + s.href} aria-label="Open {s.name}">Open</a>
          <a class="btn" href={withEdit(s.href)} aria-label="Remix {s.name}">Remix</a>
          <button class="btn quiet" onclick={() => forget(s.id)} aria-label="Delete {s.name}">Delete</button>
        </div>
      </li>
    {/each}
  </ul>
{/if}

<nav class="jump" aria-label="Kinds of look">
  {#each GROUPS as g (g.id)}<a href="#{g.id}">{g.name}</a>{/each}
</nav>

{#each GROUPS as g (g.id)}
  <h2 id={g.id}>{g.name}</h2>
  <p class="sub">{g.blurb}</p>
  <ul class="gallery presets">
    {#each g.ids.map((id) => presetById(id)!) as p (p.id)}
      <li>
        <!-- The picture repeats Open, for a pointer; keys and screen readers use Open itself. -->
        <a class="shot" href="/?p={p.id}" tabindex="-1" aria-hidden="true">
          {#if live}<Thumb design={p.design} />{:else}<span class="blank"></span>{/if}
        </a>
        <div class="meta">
          <strong>{p.name}</strong>
          <span>{p.blurb}</span>
        </div>
        <div class="actions">
          <a class="btn" href="/?p={p.id}" aria-label="Open {p.name}">Open</a>
          <a class="btn" href="/?p={p.id}&edit" aria-label="Remix {p.name}">Remix</a>
          <code>?p={p.id}</code>
        </div>
      </li>
    {/each}
  </ul>
{/each}

<style>
  h2 { font-size: 22px; font-weight: 500; margin: 48px 0 4px; scroll-margin-top: 16px; }
  .jump { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 24px; }
  .jump a {
    padding: 6px 14px;
    border: 1px solid var(--faint);
    border-radius: 999px;
    color: inherit;
    font-size: 14px;
    text-decoration: none;
  }
  .jump a:hover { border-color: var(--muted); }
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
