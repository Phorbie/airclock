/**
 * Cities you can type by name: `?z=tokyo,nyc` or `?w=paris`.
 *
 * Each line: aliases | display name | IANA zone | lat | lon. The first alias is
 * the one links are written with. Lookups ignore case, spaces, dashes,
 * underscores, dots, apostrophes and accents, so "new york", "New_York" and
 * "newyork" all work. Not a gazetteer: cities people plausibly type by hand.
 */
import type { Place } from './schema';

const TABLE = `
nyc,newyork,ny|New York|America/New_York|40.71|-74.01
boston|Boston|America/New_York|42.36|-71.06
dc,washington|Washington|America/New_York|38.91|-77.04
philly,philadelphia|Philadelphia|America/New_York|39.95|-75.17
atlanta|Atlanta|America/New_York|33.75|-84.39
miami|Miami|America/New_York|25.76|-80.19
toronto|Toronto|America/Toronto|43.65|-79.38
montreal|Montreal|America/Toronto|45.5|-73.57
detroit|Detroit|America/Detroit|42.33|-83.05
chicago,chi|Chicago|America/Chicago|41.88|-87.63
houston|Houston|America/Chicago|29.76|-95.37
dallas|Dallas|America/Chicago|32.78|-96.8
austin|Austin|America/Chicago|30.27|-97.74
minneapolis|Minneapolis|America/Chicago|44.98|-93.27
nola,neworleans|New Orleans|America/Chicago|29.95|-90.07
mexico,mexicocity,cdmx|Mexico City|America/Mexico_City|19.43|-99.13
winnipeg|Winnipeg|America/Winnipeg|49.9|-97.14
denver|Denver|America/Denver|39.74|-104.99
slc,saltlakecity,saltlake|Salt Lake City|America/Denver|40.76|-111.89
calgary|Calgary|America/Edmonton|51.05|-114.07
edmonton|Edmonton|America/Edmonton|53.55|-113.49
phoenix|Phoenix|America/Phoenix|33.45|-112.07
la,losangeles,lax|Los Angeles|America/Los_Angeles|34.05|-118.24
sf,sanfrancisco,sfo|San Francisco|America/Los_Angeles|37.77|-122.42
sanjose|San Jose|America/Los_Angeles|37.34|-121.89
sandiego|San Diego|America/Los_Angeles|32.72|-117.16
seattle,sea|Seattle|America/Los_Angeles|47.61|-122.33
portland|Portland|America/Los_Angeles|45.52|-122.68
vegas,lasvegas|Las Vegas|America/Los_Angeles|36.17|-115.14
vancouver|Vancouver|America/Vancouver|49.28|-123.12
anchorage|Anchorage|America/Anchorage|61.22|-149.9
hi,honolulu,hawaii|Honolulu|Pacific/Honolulu|21.31|-157.86
halifax|Halifax|America/Halifax|44.65|-63.58
stjohns|St. John's|America/St_Johns|47.56|-52.71
guatemala|Guatemala City|America/Guatemala|14.63|-90.51
panama|Panama City|America/Panama|8.98|-79.52
havana|Havana|America/Havana|23.11|-82.37
sanjuan|San Juan|America/Puerto_Rico|18.47|-66.11
bogota|Bogotá|America/Bogota|4.71|-74.07
lima|Lima|America/Lima|-12.05|-77.04
quito|Quito|America/Guayaquil|-0.18|-78.47
caracas|Caracas|America/Caracas|10.48|-66.9
santiago|Santiago|America/Santiago|-33.45|-70.67
ba,buenosaires|Buenos Aires|America/Argentina/Buenos_Aires|-34.6|-58.38
montevideo|Montevideo|America/Montevideo|-34.9|-56.16
saopaulo,sp,sao|São Paulo|America/Sao_Paulo|-23.55|-46.63
rio,riodejaneiro|Rio de Janeiro|America/Sao_Paulo|-22.91|-43.17
reykjavik|Reykjavík|Atlantic/Reykjavik|64.15|-21.94
london,lon,ldn|London|Europe/London|51.51|-0.13
edinburgh|Edinburgh|Europe/London|55.95|-3.19
dublin|Dublin|Europe/Dublin|53.35|-6.26
lisbon|Lisbon|Europe/Lisbon|38.72|-9.14
paris|Paris|Europe/Paris|48.86|2.35
madrid|Madrid|Europe/Madrid|40.42|-3.7
barcelona|Barcelona|Europe/Madrid|41.39|2.17
ams,amsterdam|Amsterdam|Europe/Amsterdam|52.37|4.9
brussels|Brussels|Europe/Brussels|50.85|4.35
berlin|Berlin|Europe/Berlin|52.52|13.4
munich|Munich|Europe/Berlin|48.14|11.58
frankfurt|Frankfurt|Europe/Berlin|50.11|8.68
hamburg|Hamburg|Europe/Berlin|53.55|9.99
zurich|Zurich|Europe/Zurich|47.38|8.54
geneva|Geneva|Europe/Zurich|46.2|6.14
vienna|Vienna|Europe/Vienna|48.21|16.37
prague|Prague|Europe/Prague|50.08|14.44
warsaw|Warsaw|Europe/Warsaw|52.23|21.01
budapest|Budapest|Europe/Budapest|47.5|19.04
rome|Rome|Europe/Rome|41.9|12.5
milan|Milan|Europe/Rome|45.46|9.19
copenhagen|Copenhagen|Europe/Copenhagen|55.68|12.57
oslo|Oslo|Europe/Oslo|59.91|10.75
stockholm|Stockholm|Europe/Stockholm|59.33|18.07
helsinki|Helsinki|Europe/Helsinki|60.17|24.94
tallinn|Tallinn|Europe/Tallinn|59.44|24.75
riga|Riga|Europe/Riga|56.95|24.11
vilnius|Vilnius|Europe/Vilnius|54.69|25.28
athens|Athens|Europe/Athens|37.98|23.73
bucharest|Bucharest|Europe/Bucharest|44.43|26.1
sofia|Sofia|Europe/Sofia|42.7|23.32
belgrade|Belgrade|Europe/Belgrade|44.79|20.45
kyiv,kiev|Kyiv|Europe/Kiev|50.45|30.52
istanbul|Istanbul|Europe/Istanbul|41.01|28.98
moscow|Moscow|Europe/Moscow|55.76|37.62
cairo|Cairo|Africa/Cairo|30.04|31.24
lagos|Lagos|Africa/Lagos|6.52|3.38
accra|Accra|Africa/Accra|5.6|-0.19
casablanca|Casablanca|Africa/Casablanca|33.57|-7.59
nairobi|Nairobi|Africa/Nairobi|-1.29|36.82
addisababa|Addis Ababa|Africa/Addis_Ababa|9.03|38.74
joburg,johannesburg,jnb|Johannesburg|Africa/Johannesburg|-26.2|28.05
capetown|Cape Town|Africa/Johannesburg|-33.92|18.42
telaviv|Tel Aviv|Asia/Jerusalem|32.09|34.78
jerusalem|Jerusalem|Asia/Jerusalem|31.77|35.21
beirut|Beirut|Asia/Beirut|33.89|35.5
amman|Amman|Asia/Amman|31.95|35.93
riyadh|Riyadh|Asia/Riyadh|24.71|46.68
doha|Doha|Asia/Qatar|25.29|51.53
dubai,dxb|Dubai|Asia/Dubai|25.2|55.27
abudhabi|Abu Dhabi|Asia/Dubai|24.45|54.38
tehran|Tehran|Asia/Tehran|35.69|51.39
baku|Baku|Asia/Baku|40.41|49.87
karachi|Karachi|Asia/Karachi|24.86|67.01
tashkent|Tashkent|Asia/Tashkent|41.3|69.24
delhi,newdelhi|New Delhi|Asia/Kolkata|28.61|77.21
mumbai,bombay|Mumbai|Asia/Kolkata|19.08|72.88
blr,bangalore,bengaluru|Bengaluru|Asia/Kolkata|12.97|77.59
chennai|Chennai|Asia/Kolkata|13.08|80.27
kolkata,calcutta|Kolkata|Asia/Kolkata|22.57|88.36
hyderabad|Hyderabad|Asia/Kolkata|17.39|78.49
colombo|Colombo|Asia/Colombo|6.93|79.86
kathmandu|Kathmandu|Asia/Kathmandu|27.72|85.32
dhaka|Dhaka|Asia/Dhaka|23.81|90.41
yangon|Yangon|Asia/Yangon|16.87|96.2
bangkok,bkk|Bangkok|Asia/Bangkok|13.76|100.5
hanoi|Hanoi|Asia/Ho_Chi_Minh|21.03|105.85
saigon,hcmc,hochiminh|Ho Chi Minh City|Asia/Ho_Chi_Minh|10.82|106.63
jakarta|Jakarta|Asia/Jakarta|-6.21|106.85
kl,kualalumpur|Kuala Lumpur|Asia/Kuala_Lumpur|3.14|101.69
sg,singapore,sin|Singapore|Asia/Singapore|1.35|103.82
manila|Manila|Asia/Manila|14.6|120.98
hk,hongkong,hkg|Hong Kong|Asia/Hong_Kong|22.32|114.17
shenzhen|Shenzhen|Asia/Shanghai|22.54|114.06
shanghai|Shanghai|Asia/Shanghai|31.23|121.47
beijing|Beijing|Asia/Shanghai|39.9|116.41
taipei|Taipei|Asia/Taipei|25.03|121.57
seoul|Seoul|Asia/Seoul|37.57|126.98
tokyo,tyo|Tokyo|Asia/Tokyo|35.68|139.69
osaka|Osaka|Asia/Tokyo|34.69|135.5
ulaanbaatar|Ulaanbaatar|Asia/Ulaanbaatar|47.89|106.91
vladivostok|Vladivostok|Asia/Vladivostok|43.12|131.89
perth|Perth|Australia/Perth|-31.95|115.86
darwin|Darwin|Australia/Darwin|-12.46|130.84
adelaide|Adelaide|Australia/Adelaide|-34.93|138.6
brisbane|Brisbane|Australia/Brisbane|-27.47|153.03
syd,sydney|Sydney|Australia/Sydney|-33.87|151.21
melbourne,mel|Melbourne|Australia/Melbourne|-37.81|144.96
canberra|Canberra|Australia/Sydney|-35.28|149.13
hobart|Hobart|Australia/Hobart|-42.88|147.33
nz,auckland,akl|Auckland|Pacific/Auckland|-36.85|174.76
wellington|Wellington|Pacific/Auckland|-41.29|174.78
suva,fiji|Suva|Pacific/Fiji|-18.14|178.44
guam|Guam|Pacific/Guam|13.44|144.79
utc,gmt,zulu|UTC|UTC||
`;

export interface City extends Place {
  key: string;
  /** Every name it answers to, the link key first. */
  aliases: string[];
  tz: string;
  name: string;
}

/** Lowercase, strip accents and separators: "São Paulo" → "saopaulo". */
export const normalize = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s_.'’-]+/g, '');

export const CITIES: City[] = [];
const byAlias = new Map<string, City>();

for (const line of TABLE.trim().split('\n')) {
  const [aliases, name, tz, lat, lon] = line.split('|');
  const keys = aliases.split(',');
  const city: City = { key: keys[0], aliases: keys, name, tz };
  if (lat) {
    city.lat = Number(lat);
    city.lon = Number(lon);
  }
  CITIES.push(city);
  for (const k of [...keys, normalize(name)]) if (!byAlias.has(k)) byAlias.set(k, city);
}

export function findCity(token: string): City | undefined {
  return byAlias.get(normalize(token));
}

/** The Place stored in a design for a table city: everything but the key. */
export function cityPlace(c: City): Place {
  const p: Place = { tz: c.tz, name: c.name };
  if (c.lat !== undefined) {
    p.lat = c.lat;
    p.lon = c.lon;
  }
  return p;
}

/** The table city a Place came from, if it is exactly one. */
export function cityOf(p: Place): City | undefined {
  return CITIES.find(
    (c) => c.name === p.name && c.tz === p.tz && c.lat === p.lat && c.lon === p.lon,
  );
}

let zoneIndex: Map<string, string> | undefined;
/** Case-insensitive IANA lookup: "asia/tokyo" → "Asia/Tokyo". */
export function canonicalZone(token: string): string | undefined {
  if (!zoneIndex) {
    zoneIndex = new Map();
    const list: string[] = (Intl as any).supportedValuesOf?.('timeZone') ?? [];
    for (const z of [...list, 'UTC']) zoneIndex.set(z.toLowerCase(), z);
  }
  const hit = zoneIndex.get(token.toLowerCase());
  if (hit) return hit;
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: token }).resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

/** A typed token as a clock zone: a city, an IANA zone, or nothing. */
export function resolveZone(token: string): Place | undefined {
  const t = token.trim();
  if (!t) return undefined;
  const city = findCity(t);
  if (city) return cityPlace(city);
  const tz = canonicalZone(t);
  if (!tz) return undefined;
  // "Asia/Tokyo" typed by hand: use the table city of the same name, for its coordinates.
  const same = findCity(zoneCity(tz));
  return same && same.tz === tz ? cityPlace(same) : { tz };
}

/** The city part of an IANA zone: "America/New_York" → "New York". */
export function zoneCity(tz: string): string {
  if (tz === 'UTC' || tz === 'Etc/UTC') return 'UTC';
  return tz.split('/').pop()!.replace(/_/g, ' ');
}
