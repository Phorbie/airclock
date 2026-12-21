/**
 * What each quick param does, for the reference page. Kept out of codec.ts so
 * the clock page does not carry the prose.
 */
export interface QuickDoc {
  key: string;
  long: string;
  values: string;
  does: string;
  example: string;
}

export const QUICK_DOCS: QuickDoc[] = [
  { key: 'p', long: 'preset', values: 'a preset id', does: 'Start from a preset instead of the default design. Other params apply on top.', example: '?p=watch&t=light' },
  { key: 'z', long: 'tz', values: 'cities, IANA zones or local, comma-separated', does: 'One clock per zone, in order, replacing the clocks in the center.', example: '?z=tokyo,nyc,local' },
  { key: 'l', long: 'label', values: 'text, comma-separated', does: 'Labels for the center clocks, in order. Empty entries keep the automatic label.', example: '?z=sf,nyc&l=Home,Office' },
  { key: 'ls', long: 'labelStyle', values: 'auto · city · code · offset · none', does: 'How clocks are labelled: "Tokyo", "JST", "UTC+9".', example: '?z=tokyo,london&ls=code' },
  { key: 'fc', long: 'face', values: 'digital · flip · segment · matrix · word · binary · analog · linear', does: 'The face of every clock: digits, flip cards, 7-segment LED, dot matrix, words, binary bits, a dial or tracks. Short forms: d, a, l, led, dots, words, bin.', example: '?fc=flip' },
  { key: 'h', long: 'hours', values: 'auto · 12 · 24', does: '12- or 24-hour digits. Auto follows your browser language.', example: '?h=24' },
  { key: 's', long: 'seconds', values: '0 · 1', does: 'Seconds: digits, a second hand, or a seconds bar.', example: '?s=1' },
  { key: 'b', long: 'blink', values: '0 · 1', does: 'Blink the colon every second.', example: '?b=1' },
  { key: 't', long: 'theme', values: 'auto · dark · light · sun', does: 'Auto follows your device. Sun turns light at sunrise and dark at sunset, where the first clock is.', example: '?t=sun' },
  { key: 'f', long: 'font', values: 'one of our 25 fonts (sans · serif · mono · fraunces · doto …), or any Google Font by name', does: 'The design font. Ours are self-hosted; any other name loads from Google Fonts.', example: '?f=fraunces' },
  { key: 'fg', long: 'fg', values: 'hex color, or 0', does: 'Text color. 0 returns to the theme color.', example: '?fg=ffd700' },
  { key: 'bg', long: 'bg', values: 'hex color, or 0', does: 'Background color.', example: '?bg=1a0033' },
  { key: 'ac', long: 'accent', values: 'hex color, or 0', does: 'Accent: seconds, second hand, the logo colon.', example: '?ac=ff5a36' },
  { key: 'bk', long: 'background', values: 'solid · gradient · aurora · sky · flow · lava · waves · contours · starfield · bokeh', does: 'The background. The last six move slowly in your colors (bg and ac).', example: '?bk=lava' },
  { key: 'wx', long: 'mood', values: 'off · live · rain · snow · storm · fog · clouds · stars', does: 'Weather drawn over the background. Live follows the forecast where you are.', example: '?wx=snow' },
  { key: 'w', long: 'weather', values: 'auto · a city · lat,lon · 0', does: 'Adds weather (bottom right) or moves it. Auto asks for your location.', example: '?w=paris' },
  { key: 'u', long: 'units', values: 'auto · c · f', does: 'Temperature units. Auto picks °F in the US and °C elsewhere.', example: '?w=auto&u=c' },
  { key: 'd', long: 'date', values: '0 · 1 · short · med · long · iso · weekday · daymonth · big', does: 'Hide or show the date, or pick its format.', example: '?d=long' },
  { key: 'lg', long: 'logo', values: '0 · 1', does: 'Hide or show the logo.', example: '?lg=0' },
  { key: 'k', long: 'kiosk', values: '0 · 1', does: 'Kiosk mode: no controls, screen kept awake, fullscreen on first tap, double tap toggles fullscreen.', example: '?k=1' },
  { key: 'lp', long: 'lowPower', values: '0 · 1', does: 'Update once a minute with no animation. Hides seconds.', example: '?lp=1' },
  { key: 'ly', long: 'layout', values: 'auto · row · column · grid', does: 'How several clocks share the center. Auto picks whatever gives the biggest type.', example: '?z=nyc,london,tokyo&ly=row' },
  { key: 'sz', long: 'size', values: 'xs · s · m · l · xl, or 0.3–1', does: 'How much of the center the clocks fill.', example: '?sz=xl' },
  { key: 'gs', long: 'scale', values: 'xs · s · m · l · xl, or 0.5–3', does: 'Size of everything outside the center.', example: '?gs=l' },
];
