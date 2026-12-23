/**
 * Where screens get their weather: Open-Meteo directly, or airclock.net's own
 * /api/weather, which asks MET Norway and OpenWeather and answers in the same
 * shape (worker/weather.ts). Open-Meteo until the comparison on /stats shows ours
 * is ready; then OURS turns true in one commit. One device can try either now,
 * by setting localStorage 'ac:wx-from' to 'airclock' or 'open-meteo'.
 */
const OURS = false;

export function fromAirClock(): boolean {
  try {
    const chosen = localStorage.getItem('ac:wx-from');
    if (chosen) return chosen === 'airclock';
  } catch {}
  return OURS;
}
