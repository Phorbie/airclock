<!--
  Help: how the clock works, its keys (and a TV remote's), and short guides
  for setting up a TV, an iPad by the bed and a kiosk screen. Opened with ?
  on the clock or the help button in the editor. Loaded only when opened.
  Inside a store app (lib/app.ts) it leaves out what the app does itself
  (fullscreen) and the Support link, and its guide is for that screen.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import '../editor/editor.css';
  import Icon from '../editor/Icon.svelte';
  import { installArrows } from '../lib/spatial';
  import { CONTACT, SUPPORT_URL } from '../lib/support';
  import { TV_APPS, currentApp } from '../lib/app';

  let { onclose }: { onclose: () => void } = $props();
  type Tab = 'basics' | 'keys' | 'guides';
  let tab = $state<Tab>('basics');
  let guide = $state<'tv' | 'ipad' | 'kiosk' | ''>('');
  let dialog = $state<HTMLDialogElement>();
  const app = currentApp();
  const tvApp = !!app && TV_APPS.includes(app);

  const TABS: [Tab, string][] = [
    ['basics', 'How it works'],
    ['keys', 'Keys and remote'],
    ['guides', 'Set up a screen'],
  ];
  const ALL_CLOCK_KEYS = [
    ['E', 'Customize'],
    ['P', 'Customize, at the starting looks'],
    ['A', 'Bedside: alarms and sleep sounds'],
    ['F', 'Fullscreen; or double-click the clock'],
    ['T', 'Theme: auto, dark, light, by the sun'],
    ['H', '12 or 24 hours'],
    ['S', 'Seconds on or off'],
    ['D', 'Date on or off'],
    ['K', 'Kiosk mode'],
    ['+ −', 'Bigger or smaller'],
    ['← →', 'Previous or next scene'],
    ['Tap', 'On a face drawn as a picture: see it in digits'],
    ['?', 'This help'],
  ];
  const CLOCK_KEYS = app ? ALL_CLOCK_KEYS.filter(([k]) => k !== 'F') : ALL_CLOCK_KEYS;
  const EDITOR_KEYS = [
    ['Click', 'Pick a widget on the clock'],
    ['Drag', 'Move it to another spot'],
    ['Scroll', 'Resize it'],
    ['← ↑ → ↓', 'Move a widget picked on the clock'],
    ['⇧ ← ↑ → ↓', 'In a free layout: resize it a cell'],
    ['Del', 'Delete it'],
    ['Ctrl D', 'Duplicate it'],
    ['Ctrl Z', 'Undo'],
    ['Ctrl ⇧ Z', 'Redo'],
    ['Esc', 'Back, then close'],
  ];
  const REMOTE_KEYS = [
    ['Arrows or OK', 'On the clock: bring up Customize'],
    ['Arrows', 'Move to the next button or control'],
    ['OK', 'Press it'],
    ['Back', 'Close a sheet or the editor'],
  ];

  function pickTab(t: Tab) {
    tab = t;
    guide = '';
  }

  onMount(() => {
    installArrows();
    dialog?.showModal();
  });
</script>

{#snippet keys(list: string[][])}
  <dl class="keys">
    {#each list as [k, v] (k)}
      <dt>{#each k.split(' ') as part, i (i)}<kbd>{part}</kbd>{/each}</dt>
      <dd>{v}</dd>
    {/each}
  </dl>
{/snippet}

<dialog bind:this={dialog} class="sheet ed" aria-labelledby="help-title" onclose={onclose} onclick={(e) => e.target === dialog && dialog?.close()}>
  <div class="inner">
    <header>
      <h2 id="help-title">Help</h2>
      <button class="ui-btn primary" onclick={() => dialog?.close()}>Done</button>
    </header>
    <div class="tabs" role="tablist" aria-label="Help topics">
      {#each TABS as [id, label] (id)}
        <button role="tab" id="help-tab-{id}" aria-selected={tab === id} aria-controls="help-panel" class="tab" onclick={() => pickTab(id)}>{label}</button>
      {/each}
    </div>

    <div class="panel" id="help-panel" role="tabpanel" aria-labelledby="help-tab-{tab}">
      {#if tab === 'basics'}
        <dl class="facts">
          <dt>Change anything</dt>
          <dd>Press <strong>Customize</strong> (or <kbd>E</kbd>). Start from a look, then click anything on the clock to change it, or drag it to another spot. Undo is always there.</dd>
          <dt>Your design is the link</dt>
          <dd>Every change is written into the page’s address. Bookmark it, or use <strong>Share</strong> for a link and a QR code that open the same clock on another screen. <strong>Save</strong> keeps it under Your designs in this browser.</dd>
          {#if !app}
            <dt>Fill the screen</dt>
            <dd>Press the fullscreen button beside Customize, double-click (or double-tap) the clock, or press <kbd>F</kbd>. Do the same to leave. An iPhone can’t put a page fullscreen: tap Share, then <strong>Add to Home Screen</strong>, and open Air Clock from there.</dd>
          {/if}
          <dt>Edit a screen from your phone</dt>
          <dd>The phone button beside Customize shows a QR code. Scan it, or type its code at <strong>airclock.net/pair</strong>, and every change you make on the phone shows on the screen at once. The screen stays paired until you stop it.</dd>
          <dt>Your calendar</dt>
          <dd>Add an <strong>Events</strong> widget and give it your calendar’s .ics address (Google, iCloud and Outlook all have one) to see what’s next. The address is part of the clock’s link, so share that link only with people who may see your events.</dd>
          <dt>Nothing to sign up for</dt>
          <dd>Designs travel in their links. Alarms, photos and Keep this screen on stay on this device and are never part of a link. Pairing passes through airclock.net, which keeps only the paired screen’s latest design. Open screens are counted, without cookies or IDs; <a href="/privacy">Privacy</a> says how, and turns it off.</dd>
          <dt>Changes through the day</dt>
          <dd>Scenes, near the end of Customize, give one design other looks by time, weekday, sunrise and sunset, or screen shape: a dim red clock after dark, a calendar at weekends.</dd>
          <dt>By the bed</dt>
          <dd>The clock button beside Customize sets alarms with a sunrise wake-up and plays sleep sounds. An alarm rings only while this page is open on a screen that is on.</dd>
          <dt>Always on</dt>
          <dd>Once loaded, the clock keeps running without a connection, and updates itself when a new version is out. Kiosk mode keeps the screen on and hides the cursor.</dd>
        </dl>
        <p class="links">
          <a href="/presets">All the looks</a>
          <a href="/reference">Every option</a>
          <a href="/privacy">Privacy</a>
          {#if SUPPORT_URL && !app}<a href={SUPPORT_URL} target="_blank" rel="noopener">Support Air Clock</a>{/if}
          <a href="mailto:{CONTACT}">{CONTACT}</a>
        </p>
      {:else if tab === 'keys'}
        <h3>On the clock</h3>
        {@render keys(CLOCK_KEYS)}
        <h3>In Customize</h3>
        {@render keys(EDITOR_KEYS)}
        <h3>With a TV remote</h3>
        {@render keys(REMOTE_KEYS)}
      {:else if tvApp}
        <ol>
          <li>Press an arrow or OK to bring up the clock’s buttons, then choose the phone button, <strong>Edit from your phone</strong>, and scan its code: your phone is now the TV’s editor. Or use <strong>Customize</strong> on the TV itself: the arrows move between controls, OK presses, and Back goes back.</li>
          <li>Turn on <strong>Keep this screen on</strong>, the button beside Customize, or <strong>Kiosk mode</strong> under Screen.</li>
          <li>In the TV’s own settings, turn off the screen saver, auto power off and any sleep or eco timer. They can switch the screen off whatever Air Clock asks.</li>
        </ol>
        <p class="ui-hint">The TV stays paired: change it from your phone again any time with the same code.</p>
      {:else if app}
        <ol>
          <li>Pick <strong>Nightstand</strong>, or any look you like, and plug the device in.</li>
          <li>Turn on <strong>Keep this screen on</strong>, the button beside Customize.</li>
          <li>Set alarms with the clock button beside Customize.</li>
          {#if app === 'android'}
            <li>Or let it take over while the device charges: in Settings, Display, Screen saver, choose <strong>Air Clock</strong>. It shows the look you last chose here.</li>
          {/if}
        </ol>
        <p class="ui-hint">An alarm rings only while Air Clock is open and the screen is on.</p>
      {:else}
        <div class="guides">
          {#each [['tv', 'A TV'], ['ipad', 'An iPad by the bed'], ['kiosk', 'A kiosk or wall screen']] as [id, label] (id)}
            <button class="ui-btn guide" aria-expanded={guide === id} onclick={() => (guide = guide === id ? '' : (id as typeof guide))}>
              <Icon name={guide === id ? 'down' : 'chevron'} size={16} />{label}
            </button>
            {#if guide === id && id === 'tv'}
              <ol>
                <li>Open the TV’s web browser and go to <strong>airclock.net</strong>.</li>
                <li>Press an arrow or OK to bring up the clock’s buttons, then choose the phone button, <strong>Edit from your phone</strong>, and scan its code: your phone is now the TV’s editor. Or use <strong>Customize</strong> on the TV itself: the arrows move between controls, OK presses, and Back goes back.</li>
                <li>Pick a look and choose the fullscreen button beside Customize to hide the browser’s bars. Then turn on <strong>Kiosk mode</strong> under Screen, so the page keeps the screen on.</li>
                <li>In the TV’s own settings, turn off the screen saver, auto power off and any sleep or eco timer. They can switch the screen off whatever the page asks.</li>
                <li>If the controls look small, add <code>?tv</code> to the address; <code>?tv=0</code> turns that off.</li>
              </ol>
              <p class="ui-hint">The TV stays paired: change it from your phone again any time by opening the same link.</p>
            {:else if guide === id && id === 'ipad'}
              <ol>
                <li>In Safari, open <strong>airclock.net</strong> and pick <strong>Nightstand</strong>, or any look you like.</li>
                <li>Tap Share, then <strong>Add to Home Screen</strong>, and open Air Clock from there: it fills the screen.</li>
                <li>Set alarms with the clock button beside Customize, and plug the iPad in.</li>
                <li>Turn on <strong>Keep this screen on</strong>. On iPadOS before 16.4 the page can’t do that: set Settings › Display &amp; Brightness › Auto-Lock to Never.</li>
                <li>To keep it on the clock, turn on Guided Access in Settings › Accessibility.</li>
              </ol>
              <p class="ui-hint">An alarm rings only while Air Clock is open and the screen is on. If the iPad locks, it can’t ring.</p>
            {:else if guide === id && id === 'kiosk'}
              <ol>
                <li>Build the design, then copy its link from <strong>Share</strong>. Or pair the screen with a phone (the phone button beside Customize) and change it from there whenever you like.</li>
                <li>Turn on <strong>Kiosk mode</strong> under Screen: the screen stays on, the cursor hides, and the first tap goes fullscreen.</li>
                <li>Start the browser full screen on that link, for example <code>chromium --kiosk "https://airclock.net/?p=desk"</code>.</li>
                <li>On a Raspberry Pi or other small board, turn on <strong>Low power</strong>. On an OLED screen, turn on pixel shift; set screen-off hours for the night.</li>
              </ol>
              <p class="ui-hint">It keeps running offline and reloads itself when Air Clock is updated.</p>
            {/if}
          {/each}
        </div>
      {/if}
    </div>
  </div>
</dialog>

<style>
  .sheet {
    border: 0;
    padding: 0;
    width: min(600px, calc(100vw - 24px));
    max-height: calc(100dvh - 24px);
    border-radius: 16px;
    background: var(--ui-bg);
    box-shadow: var(--ui-shadow);
    user-select: text;
    -webkit-user-select: text;
  }
  .sheet::backdrop { background: rgb(0 0 0 / 0.45); backdrop-filter: blur(3px); }
  .inner { padding: 8px 20px 20px; display: grid; gap: 14px; }
  header { display: flex; align-items: center; justify-content: space-between; }
  h2 { margin: 0; font-size: 17px; }
  h3 { margin: 18px 0 8px; font-size: 13px; color: var(--ui-muted); font-weight: 600; }
  h3:first-child { margin-top: 0; }
  .tabs { display: flex; flex-wrap: wrap; gap: 6px; }
  .tab {
    height: 32px;
    padding: 0 13px;
    border-radius: 999px;
    border: 1px solid var(--ui-line);
    background: var(--ui-raise);
    cursor: pointer;
  }
  .tab:hover { background: var(--ui-hover); }
  .tab[aria-selected='true'] { background: var(--ui-accent-soft); border-color: var(--ui-accent); font-weight: 550; }
  .panel { font-size: 14px; line-height: 1.5; }
  .facts { margin: 0; display: grid; gap: 4px; }
  .facts dt { font-weight: 600; margin-top: 8px; }
  .facts dt:first-child { margin-top: 0; }
  .facts dd { margin: 0; color: var(--ui-muted); }
  .links { display: flex; flex-wrap: wrap; gap: 16px; margin: 14px 0 0; }
  .links a, dd a { color: var(--ui-accent); }
  .keys { display: grid; grid-template-columns: max-content 1fr; gap: 6px 14px; margin: 0; align-items: baseline; }
  .keys dd { margin: 0; color: var(--ui-muted); }
  kbd {
    display: inline-block;
    min-width: 22px;
    margin-right: 3px;
    padding: 0 6px;
    border: 1px solid var(--ui-line);
    border-bottom-width: 2px;
    border-radius: 5px;
    font: 500 12px/1.6 var(--ui-font);
    text-align: center;
    color: var(--ui-fg);
  }
  .guides { display: grid; gap: 6px; justify-items: start; }
  .guide { gap: 6px; }
  ol { margin: 4px 0 0; padding-left: 22px; display: grid; gap: 6px; }
  ol + .ui-hint { margin: 2px 0 8px; font-size: 13px; }
  code { font-family: 'JetBrains Mono Variable', ui-monospace, monospace; font-size: 12.5px; overflow-wrap: anywhere; }
</style>
