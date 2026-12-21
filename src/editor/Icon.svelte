<!-- Line icons for the editor, 24×24, stroked with the current color. -->
<script lang="ts">
  let { name, size = 18 }: { name: keyof typeof PATHS; size?: number } = $props();
</script>

<script module lang="ts">
  export type IconName = keyof typeof PATHS;
  const PATHS = {
    undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
    redo: 'm15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
    close: 'M6 6l12 12M18 6 6 18',
    back: 'm15 18-6-6 6-6',
    plus: 'M12 5v14M5 12h14',
    shuffle: 'M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3',
    duplicate: 'M9 9h10v10H9zM5 15V5h10',
    share: 'M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5',
    devices: 'M3 5h12v9H3zM7 18h4M18 9h3v10h-3z',
    check: 'm5 12 5 5 9-10',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
    pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    chevron: 'm9 6 6 6-6 6',
    down: 'm6 9 6 6 6-6',
    warn: 'M12 4 2.5 20h19L12 4zM12 10v4M12 17v.5',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    date: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
    weather: 'M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 11a3.5 3.5 0 0 0 1 7z',
    logo: 'M5 19 10 5h1l5 14M7 14h7M19 9v.5M19 15v.5',
    progress: 'M12 3a9 9 0 1 1-9 9M12 7a5 5 0 1 1-5 5',
    countdown: 'M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9',
    timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M10 2h4M19 5l1.5 1.5',
    text: 'M5 6V4h14v2M12 4v16M9 20h6',
    calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2',
    timeline: 'M3 12h18M7 9v6M14 8v8M5 17h6M13 17h6',
    sky: 'M15 4a7 7 0 1 0 5 12A8 8 0 0 1 15 4zM5 4v2M4 5h2M19 20v2M18 21h2',
    solar: 'M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM19.5 7.5v.5M7 17.2v.5',
    moon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 3a9 9 0 0 1 0 18c-3-2-4.5-5.5-4.5-9S9 5 12 3zM15 9v.5M16 14v.5',
    earth: 'M3 6h18v12H3zM8 6c1 3 0 4-2 5M14 18c0-3 3-3 3-6s2-3 4-3M12 6v12',
    scene: 'M4 5h16v11H4zM8 20h8M7 9l3 3 2-2 5 4',
    save: 'M6 3h10l4 4v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 3v5h7M8 21v-7h8v7',
    link: 'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1',
    edit: 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4',
    help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.4 2.33c-.55.22-.9.75-.9 1.34V14M12 17v.5',
    move: 'M12 3v18M3 12h18M12 3 9 6M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
    keyboard: 'M3 7h18v11H3zM7 11h.01M11 11h.01M15 11h.01M8 15h8',
    expand: 'M4 14v6h6M20 10V4h-6M4 20l7-7M20 4l-7 7',
    phone: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2',
    events: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h8M8 17h5',
    sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z',
  };
</script>

<svg class="i" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d={PATHS[name]} /></svg>

<style>
  .i {
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
