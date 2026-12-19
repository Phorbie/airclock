/**
 * Where the sun is: enough astronomy for a day/night marker.
 * Low-precision solar position (about 0.01°), good for 1950–2050.
 */
const RAD = Math.PI / 180;

/** Sun's elevation above the horizon in degrees at `date` for a point on Earth. */
export function solarElevation(date: Date, lat: number, lon: number): number {
  const d = date.getTime() / 86400000 - 10957.5; // days since J2000.0
  const g = (357.529 + 0.98560028 * d) * RAD; // mean anomaly
  const q = 280.459 + 0.98564736 * d; // mean longitude
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD; // ecliptic longitude
  const e = (23.439 - 0.00000036 * d) * RAD; // obliquity
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (((18.697374558 + 24.06570982441908 * d) % 24) + 24) % 24;
  const ha = (gmst * 15 + lon) * RAD - ra;
  const el = Math.asin(
    Math.sin(lat * RAD) * Math.sin(dec) + Math.cos(lat * RAD) * Math.cos(dec) * Math.cos(ha),
  );
  return el / RAD;
}

export type Daylight = 'day' | 'twilight' | 'night';

/** Day while any of the sun is up, twilight down to 6° below, night after that. */
export function daylight(date: Date, lat: number, lon: number): Daylight {
  const el = solarElevation(date, lat, lon);
  return el > -0.833 ? 'day' : el > -6 ? 'twilight' : 'night';
}
