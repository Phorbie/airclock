# Air Clock

A clock you configure entirely through the URL. Build a link, paste it into a
kiosk browser, an always-on display, or just a tab you keep open.

Designed to look right on any screen size and aspect ratio — desktop monitor,
phone, Raspberry Pi panel, embedded display.

## Local development

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # outputs ./dist
npm run preview  # serve ./dist locally
```

Requires Node 18.17+ (Astro 4 minimum).

## URL schema

Everything is driven by query-string params. Defaults are sensible, so `/`
on its own gives you a working clock. Every param has a one-letter alias —
type whichever you prefer; both parse.

| Long | Short | Values | Default | Notes |
| --- | --- | --- | --- | --- |
| `tz` | `z` | comma-list (city shortcut **or** IANA zone) | browser tz | `z=nyc,london,tokyo` or `z=America/New_York` |
| `label` | `l` | comma-list of strings | derived from `tz` | positional with `tz` |
| `labelStyle` | `ls` | `full` · `code` | `full` | `"New York"` vs `"EST"` for auto-derived labels |
| `face` | `fc` | `digital` · `analog` · `linear` | `digital` | render mode |
| `analogDial` | `ad` | `0` · `1` | `1` | analog outer circle (face) |
| `analogNumerals` | `an` | `0` · `1` | `0` | analog 1–12 numerals |
| `analogArrows` | `aa` | `0` · `1` | `0` | arrow-tipped hour/minute hands |
| `analogSecond` | `as` | `0` · `1` | `0` | analog second hand |
| `secondAnim` | `sa` | `tick` · `sweep` | `tick` | analog second hand motion |
| `format` | `h` | `12` · `24` | `12` | hour format (digital only) |
| `seconds` | `s` | `0` · `1` | `0` | show seconds |
| `date` | `d` | `0` · `1` | `1` | show the date (corner widget) |
| `dateFormat` | `df` | `short` · `med` · `long` · `iso` | `med` | `5/17/2026` · `Sat, May 17` · `Saturday, May 17, 2026` · `2026-05-17` |
| `datePos` | `dp` | `tl` · `tr` · `bl` · `br` · `under` · `right` | `tr` | screen corners, or attached to the clock |
| `size` | `sz` | `xs` · `s` · `m` · `l` · `xl` | `m` | scales the time digits |
| `dateSize` | `ds` | `xs` · `s` · `m` · `l` · `xl` | `m` | scales the date text |
| `globalSize` | `gs` | `xs` · `s` · `m` · `l` · `xl` | `m` | master multiplier on everything |
| `meridian` | `mer` | `0` · `1` | `1` | show AM/PM (12-hour mode only) |
| `weatherIcon` | `wi` | `0` · `1` | `1` | show weather glyph |
| `weatherStyle` | `wst` | `color` · `mono` · `outline` | `color` | glyph rendering: emoji / mono / line-art SVG |
| `weatherSun` | `wsn` | `0` · `1` | `0` | show today's sunrise / sunset line |
| `weatherCondition` | `wc` | `0` · `1` | `1` | show weather condition label |
| `weatherSize` | `ws` | `xs` · `s` · `m` · `l` · `xl` | `m` | scales the weather widget |
| `weatherPos` | `wp` | `tl` · `tr` · `bl` · `br` | `br` | weather widget corner |
| `weather` | `w` | `1` · `auto` · `lat,lon` | off | `1`/`auto` asks the browser for your location; `lat,lon` pins it |
| `units` | `u` | `c` · `f` | `f` | temperature units |
| `font` | `f` | `sans` · `mono` · `serif` · `display` | `sans` | Inter · JetBrains Mono · EB Garamond · Space Grotesk |
| `theme` | `t` | `dark` · `light` · `auto` | `auto` | follows the OS when `auto` |
| `fg` | `fg` | hex without `#` | from theme | foreground override (main time digits) |
| `bg` | `bg` | hex without `#` | from theme | background override |
| `accent` | `ac` | hex without `#` | muted | secondary text — colon, seconds, AM/PM, labels, date, weather |
| `kiosk` | `k` | `0` · `1` | `0` | hide UI, wake-lock, fullscreen-on-first-tap |
| `blink` | `b` | `0` · `1` | `0` | blink the colon (opt-in) |
| `logo` | `lg` | `0` · `1` | `1` | show the Air:Clock wordmark |
| `layout` | `ly` | `auto` · `row` · `column` · `grid` | `auto` | arrangement of multiple clocks |

City shortcuts cover the obvious ones (`nyc`, `la`, `sf`, `chicago`, `london`,
`paris`, `berlin`, `tokyo`, `sydney`, `dubai`, `singapore`, `hk`, `utc`, etc).
Anything that isn't a shortcut is passed through as a raw IANA zone name.

Sensible-defaults rule: the schema is small and stable. Anything added later
must keep older URLs working.

### Examples

- `/` — local time, 24-hour, seconds + date, system theme
- `/?s=0&d=0` — just the time, very minimal
- `/?z=nyc,london,tokyo&s=0` — three world clocks
- `/?w=1&u=f&f=mono` — current location's weather (browser geolocates), mono font
- `/?w=40.71,-74.01&u=f` — pinned to NYC coords
- `/?t=dark&k=1` — bedside mode (kiosk, dark)
- `/?fg=ffd700&bg=1a0033&f=display` — custom colors

Keyboard shortcuts (when no input is focused):
<kbd>S</kbd> open settings ·
<kbd>F</kbd> fullscreen ·
<kbd>T</kbd> cycle theme ·
<kbd>H</kbd> 12 / 24 hour ·
<kbd>D</kbd> toggle date ·
<kbd>K</kbd> toggle kiosk ·
<kbd>+</kbd>/<kbd>−</kbd> larger/smaller clock ·
<kbd>Esc</kbd> close panel.

The settings panel writes back into the URL — configure, then copy the link.

## Deploying to Cloudflare Pages

Air Clock is a fully static site. No SSR adapter, no functions — just HTML,
CSS, and a few KB of JS.

### Option A: connect a Git repo (recommended)

1. Push this folder to a Git host (GitHub, GitLab, Bitbucket).
2. In the Cloudflare dashboard: **Workers & Pages → Create → Pages → Connect to Git**.
3. Pick the repo. Set:
   - **Framework preset:** Astro
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Node version:** 18 or newer (set `NODE_VERSION=20` in env vars if needed)
4. Deploy. Every push to the main branch will redeploy.
5. **Custom domain:** in the project settings, **Custom domains → Set up a custom domain**, enter `airclock.net`. Cloudflare handles the DNS automatically if the domain is on Cloudflare; otherwise it gives you a CNAME target.

### Option B: direct upload with Wrangler

```sh
npm install -g wrangler
npm run build
wrangler pages deploy dist --project-name air-clock
```

The `public/_headers` file sets reasonable caching headers (immutable for
fingerprinted assets in `/_astro/*`, no-cache for HTML).

## How it's built

- **Astro 4**, static output. No client-side framework — the clock is plain
  DOM updated by a small JS module.
- `src/lib/settings.js` parses URL params into a typed settings object.
- `src/lib/clock.js` is the tick loop and `Intl.DateTimeFormat`-based renderer.
- `src/lib/weather.js` wraps Open-Meteo.
- `src/lib/kiosk.js` covers wake-lock, fullscreen, cursor hiding.
- `src/pages/index.astro` glues them together.
- `src/pages/presets.astro` is the gallery / docs page.

Adding a new font means editing one object (`FONTS` in `settings.js`); a new
theme is the same (`THEMES`). Both are intentionally short — the project's
goal is restraint, not options for the sake of options.

## Roadmap (not built yet)

- ~~Analog clock face as an alternate render mode~~ — done (`?fc=analog`)
- Calendar / next-event line (Google Calendar via OAuth, or .ics URL)
- ~~Sunrise/sunset indicator when `weather` is set~~ — done (`?wsn=1`)
- PWA / offline support (the clock works offline naturally; just needs a manifest + service worker)
- Easter eggs (special preset URLs, time-based surprises, hidden key combos)
