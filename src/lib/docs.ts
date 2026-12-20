/**
 * One line of help per option, for the editor and the reference page. It lives
 * apart from schema.ts so the clock page does not carry the prose. Keys are
 * scope.option: a widget type, theme, display, base (every widget), or look
 * (the style options every text widget shares).
 */
export const DOCS: Record<string, string> = {
  'look.font': 'Empty uses the design font. Any Google Font works by name.',
  'look.width': 'Narrower or wider letters, for fonts with a width axis: Archivo, Bricolage Grotesque, Martian Mono.',
  'look.color': 'This widget only; empty follows the design.',
  'look.accent': 'Seconds, second hands, lit bits and rings.',
  'look.gradient': 'Blends the color into the accent, top to bottom.',
  'clock.label': 'Leave empty to label automatically.',
  'clock.labelStyle': 'Auto shows the city when the clock is not local time or there is more than one clock.',
  'clock.face': 'Digits, flip cards, LED segments, dot matrix, words, binary, a dial, or tracks.',
  'clock.hours': 'Auto follows the browser language.',
  'clock.seconds': 'Digits, a second hand, or a seconds track.',
  'clock.change': 'How digits change. Still in low power and when the system asks for reduced motion.',
  'clock.words': 'A grid of letters lit in five-minute steps, or the time as a sentence.',
  'clock.hands': 'Auto uses the hands that suit the dial.',
  'clock.motion': 'Tick steps with a slight ease; railway sweeps round in 58 seconds and waits at 12.',
  'clock.dialColor': 'Fills the dial.',
  'clock.dayOffset': 'Shows "+1 day" when this clock is on a different date than yours.',
  'clock.hoursOffset': 'Shows "+5h" next to the label.',
  'clock.dayNight': 'Needs a city with coordinates.',
  'date.zone': '"clock" follows the first clock.',
  'weather.place': '"auto" asks the browser for your location.',
  'weather.emphasis': 'Makes the icon, the temperature, or both large.',
  'progress.zone': '"clock" follows the first clock.',
  'theme.mode': 'Sun turns light at sunrise and dark at sunset, where the first clock is.',
  'theme.background': 'Aurora drifts slowly; sky follows the sun where the first clock is.',
  'theme.bg2': 'Where the gradient ends. Empty mixes in the accent.',
  'theme.image': 'A picture from the web (https). It stays in the link, not on our server.',
  'theme.dim': 'Darkens the picture so the time stays readable.',
  'theme.font': 'One of 25 self-hosted fonts, or any Google Font by name.',
  'display.fill': 'How much of the center area the main widgets fill.',
  'display.arrange': 'How several widgets in the center share the space.',
  'display.scale': 'Scales widgets outside the center.',
  'display.kiosk': 'Hides controls, keeps the screen awake, fullscreen on first tap.',
  'display.lowPower': 'Updates once a minute, no animation.',
};

export const docFor = (scope: string, key: string): string | undefined =>
  DOCS[`${scope}.${key}`] ?? DOCS[`look.${key}`];
