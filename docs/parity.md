# v1 → v2 parity

v1 kept 43 URL params. v2 replaces them with a design schema
(`src/lib/schema.ts`), so each v1 option now lives on a widget, the theme or
the display. Every option is in the editor. **Quick** means it can also be
written as a readable quick param; the rest travel in `#d=`.

Old v1 links are not translated: v2 makes no promise to keep them working.
Params that kept their names (`z`, `l`, `ls`, `fc`, `h`, `s`, `d`, `w`, `u`,
`f`, `t`, `fg`, `bg`, `ac`, `k`, `b`, `lg`, `ly`, `sz`, `gs`) mostly still do.

## Options

| v1 param | v2 | Quick | Notes |
| --- | --- | --- | --- |
| `tz` `z` | clock `zone` | `z` | Cities keep their own names: `mumbai` is labelled Mumbai, not Kolkata |
| `label` `l` | clock `label` | `l` | |
| `labelStyle` `ls` | clock `labelStyle` | `ls` | Adds `auto`, `city`, `offset`, `none`. Codes fixed: IST, CST, KST, MSK… |
| `face` `fc` | clock `face` | `fc` | Per clock, so faces can be mixed. Adds flip, segment, matrix, word, binary |
| `analogDial` `ad` | clock `ring` | | The ring on the classic dial. `dial` now picks one of six dials |
| `analogNumerals` `an` | clock `numerals` | | Shared with the linear face |
| `analogArrows` `aa` | clock `hands: arrow` | | |
| `analogSecond` `as` | clock `seconds` | `s` | One seconds option for every face |
| `secondAnim` `sa` | clock `motion` | | |
| `linearNumerals` `ln` | clock `numerals` | | |
| `linearTicks` `lt` | clock `ticks` | | |
| `linearDot` `lds` | clock `marker` | | |
| `linearDotSize` `ldz` | clock `markerSize` | | Continuous, 0.5–2 |
| `linearFull` `lfw` | clock `wide` | | |
| `format` `h` | clock `hours` | `h` | Adds `auto`, from the browser language |
| `seconds` `s` | clock `seconds` | `s` | |
| `meridian` `mer` | clock `meridiem` | | |
| `date` `d` | date widget present | `d` | `d=0` also removes dates shown inside clocks |
| `dateFormat` `df` | date `format`, clock `dateFormat` | `d=<format>` | Adds `weekday`, `daymonth` |
| `datePos` `dp` | date widget slot, or clock `date: below / beside` | | Any of nine slots |
| `bigDate` `bd` | date `big` | `d=big` | Adds week number and day of year |
| `size` `sz` | display `fill` | `sz` | Now a fraction of the center (0.3–1); `xs`–`xl` still accepted |
| `globalSize` `gs` | display `scale` | `gs` | Scales everything outside the center |
| `dateSize` `ds` | widget `size` | | Every widget has a size |
| `weather` `w` | weather widget `place` | `w` | Adds city names: `w=paris` |
| `units` `u` | weather `units` | `u` | Adds `auto` (°F in the US, °C elsewhere). v1 defaulted to °F |
| `weatherIcon` `wi` | weather `icon` | | |
| `weatherStyle` `wst` | weather `iconStyle` | | `color` is now drawn, not emoji |
| `weatherCondition` `wc` | weather `condition` | | |
| `weatherSun` `wsn` | weather `sun` | | |
| `weatherSize` `ws` | widget `size` | | |
| `weatherPos` `wp` | weather widget slot | | Any of nine slots |
| `bigWeatherIcon` `bwi` | weather `emphasis: icon` | | |
| `bigWeatherTemp` `bwt` | weather `emphasis: temp` | | `both` is new |
| `font` `f` | theme `font`, widget `font` | `f` | 25 self-hosted fonts; any other name loads from Google Fonts. Fonts can differ per widget |
| `theme` `t` | theme `mode` | `t` | Adds `sun`: light from sunrise to sunset |
| `fg` `bg` `accent` | theme `fg` `bg` `accent` | `fg` `bg` `ac` | `0` returns to the theme color |
| `kiosk` `k` | display `kiosk` | `k` | Now keeps the screen awake; double tap toggles fullscreen (documented in v1, never wired) |
| `blink` `b` | clock `blink` | `b` | Synced to the second |
| `logo` `lg` | logo widget | `lg` | Shown by default, top left |
| `layout` `ly` | display `arrange` | `ly` | Auto picks the arrangement with the biggest type |

New in v2: multiple clocks anywhere on screen, `hoursOffset`, `dayOffset`,
`dayNight`, `workHours`, `pad`, weather `name`, low-power mode, `p=` presets in
links, offline support, self-updating after deploys. Phase 3 added the flip,
segment, matrix, word and binary faces, six dials, hand shapes and colors,
digit transitions, the progress widget, per-widget style (`font`, `weight`,
`width`, `tracking`, `color`, `accent`, `gradient`, `glow`) and backgrounds.
Phase 4 added the countdown, timer (with Pomodoro and stopwatch), text,
calendar and timeline widgets; weather `feels`, `rain`, `uv`, `air`, `hourly`,
`days`, `arc` and `moon`; scenes; and the display options `oled`, `shift`,
`dim`, `off` (screen-off hours), `chime` and `switch`.
Phase 5 added on-screen weather (`weather`, quick param `wx`), six generative
backgrounds (`flow`, `lava`, `waves`, `contours`, `starfield`, `bokeh`;
quick param `bk`), a photo frame (`image` with several links, `photos`,
`every`, `drift`), the sky tonight widget, live values in text, Surprise me in
the editor, and a bedside mode with alarms and sleep sounds. Alarms and sleep
sounds belong to the device, not the design, so they are never in a link.
Phase 6 added the space faces (`orbit`, `constellation`, `eclipse`,
`stardust`), the clock option `time` (`earth`, `mars`, `sidereal`), the
solar system, moon and day-and-night widgets, and five space backgrounds
(`nightsky` with its `lines` option, `orrery`, `earth`, `nebula`, `planet`).

## Presets

All ten v1 presets are rebuilt as v2 designs and reachable as `?p=<id>`:
`minimal`, `bedside`, `world`, `analog`, `watch`, `linear`, `weather` (Mono
weather), `serif` (Light serif), `colors` (Custom colors), `analog-world`.
New ones: `desk`, `calendar`, `flip`, `led`, `matrix`, `words`, `sentence`,
`binary`, `railway`, `chrono`, `roman`, `bauhaus`, `year`, `sky`, `aurora`,
`sunset`, `neon`, `departures`, `poster`, `pixel`, `roll`, `pomodoro`,
`newyear`, `month`, `quotes`, `planner`, `forecast`, `kitchen`, `daynight`,
`rainy`, `stargazer`, `lava`, `nightstand`, `hello`, `snowday`,
`observatory`, `starchart`, `orbit`, `totality`, `stardust`, `solar`, `mars`,
`mission` and `moonlight`.

## Features

| v1 feature | v2 |
| --- | --- |
| Settings panel that edits the page live | The editor (`E`, or the Customize button): edits on the clock itself, with drag, resize and undo |
| Saving your own presets (localStorage) | Share → Save to my designs. Saved designs lead "Start from" in the editor and "Your designs" in the gallery |

Nothing from v1 is missing.
