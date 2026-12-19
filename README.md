# Air Clock

The most customizable clock for any screen: a phone on the nightstand, a TV on
the wall, a Raspberry Pi in the hallway. Every design is a link.

```
https://airclock.net/?z=tokyo,nyc,london&ls=code     three cities with zone codes
https://airclock.net/?p=watch&t=light                a preset, on a light theme
https://airclock.net/?p=bedside                      dim, warm, kiosk, low power
https://airclock.net/#d=…                            any design at all
```

Every option, preset and city is listed at [/presets](https://airclock.net/presets),
which is generated from the same schema the app runs on.

## This is v2

v2 is a rewrite. Compared with v1:

- **Designs, not settings.** A design is a list of widgets (clock, date, weather,
  logo) placed in nine slots, plus a theme. Any number of clocks, each with its
  own zone, face and options.
- **The time fills the screen.** The center measures its widgets and picks the
  arrangement and size that give the biggest type at the chosen fill. Corners
  scale with the viewport and shrink to fit on narrow screens.
- **Links that read well.** `toUrl` writes quick params whenever they rebuild the
  design exactly, and falls back to the whole design, deflated, in `#d=`.
- **World-clock details.** Zone codes people recognise (IST for Kolkata, not
  "GMT+5:30"), "Tomorrow" markers, hours from local, a sun or moon for day and
  night, dimming outside working hours.
- **Built for screens that stay on.** One shared ticker aligned to the second,
  animation frames only while a hand sweeps, nothing while the tab is hidden, a
  low-power mode that updates once a minute, wake lock in kiosk mode, offline
  support, and a reload when a new version is deployed.

The editor (Phase 2 of the plan) is next; until then the menu offers presets,
copy link and keyboard shortcuts. [docs/parity.md](docs/parity.md) maps every v1
option onto v2.

## Keyboard

`F` fullscreen · `T` theme · `H` 12/24 hours · `S` seconds · `D` date ·
`K` kiosk · `+` `−` size · `P` presets · `Esc` close

## Development

Node 22 or later.

```bash
npm install
npm run dev          # http://localhost:4321
npm run verify       # typecheck, unit tests, build, JS budget, screenshot matrix
```

| Script | What it does |
| --- | --- |
| `npm test` | Unit tests (Vitest): schema, links, time zones, cities, sun, presets |
| `npm run size` | Fails when the JS the clock page loads exceeds 40 KB gzipped |
| `npm run screens` | Every preset at six viewports (phone, phone landscape, tablet, Pi 800×480, TV, ultrawide) with a fixed time and mocked weather; checks for console errors, widgets off screen or overlapping, and a center that fills too little. Writes `screens/*.png`, contact sheets and `report.json` |
| `npm run icons` | Renders the app icons |

### Layout of the code

```
src/lib/schema.ts        every option, declared once: validation, defaults, minify, docs
src/lib/codec.ts         reading links: quick params and #d=
src/lib/link.ts          writing links: the shortest form that rebuilds a design (lazy)
src/lib/presets.ts       the default design and the presets
src/lib/cities.ts        cities you can type, with zones and coordinates
src/lib/time.ts          zone arithmetic, labels, codes, date formats
src/lib/sun.ts           solar elevation for the day/night marker
src/lib/ticker.svelte.ts the shared clock
src/lib/weather.svelte.ts Open-Meteo feeds, shared per place, cached offline
src/lib/kiosk.ts         wake lock, cursor hiding, fullscreen gestures
src/components/          App, Stage (nine slots), Fit (auto-sizing), widgets, Menu
src/pages/presets.astro  the reference page, generated at build time
```

Weather comes from [Open-Meteo](https://open-meteo.com) and needs no key.
