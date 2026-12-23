import { describe, expect, it } from 'vitest';
import {
  MET_SYMBOLS, OW_IDS, apparent, buildReading, euAqi, metToWmo, owToWmo, sunTimes, throughCloud, usAqi, type Met, type MetStep,
} from '../worker/weather-shape';
import { describeCode } from '../src/lib/wmo';
import { moodFor } from '../src/lib/ambience';

describe('weather codes', () => {
  it('reads every MET symbol, day and night, as a code our icons know', () => {
    for (const s of MET_SYMBOLS) {
      for (const end of ['', '_day', '_night', '_polartwilight']) {
        const code = metToWmo(s + end);
        expect(code, s + end).not.toBeNull();
        expect(describeCode(code!).text, `${s + end} → ${code}`).not.toBe('');
      }
    }
  });

  it('reads MET symbols as their kind and strength', () => {
    expect(metToWmo('clearsky_night')).toBe(0);
    expect(metToWmo('fair_day')).toBe(1);
    expect(metToWmo('partlycloudy_polartwilight')).toBe(2);
    expect(metToWmo('cloudy')).toBe(3);
    expect(metToWmo('fog')).toBe(45);
    expect(metToWmo('lightrain')).toBe(61);
    expect(metToWmo('rain')).toBe(63);
    expect(metToWmo('heavyrain')).toBe(65);
    expect(metToWmo('lightrainshowers_day')).toBe(80);
    expect(metToWmo('heavyrainshowers_night')).toBe(82);
    expect(metToWmo('lightsleet')).toBe(68);
    expect(metToWmo('sleetshowers_day')).toBe(83);
    expect(metToWmo('heavysleetshowers_day')).toBe(84);
    expect(metToWmo('lightsnow')).toBe(71);
    expect(metToWmo('heavysnow')).toBe(75);
    expect(metToWmo('snowshowers_night')).toBe(85);
    expect(metToWmo('heavysnowshowers_day')).toBe(86);
    expect(metToWmo('lightssleetshowersandthunder_day')).toBe(95);
    expect(metToWmo('heavysnowandthunder')).toBe(95);
    expect(metToWmo('nonsense')).toBeNull();
  });

  it('reads every OpenWeather condition as a code our icons know', () => {
    for (const id of OW_IDS) {
      const code = owToWmo(id);
      expect(code, String(id)).not.toBeNull();
      expect(describeCode(code!).text, `${id} → ${code}`).not.toBe('');
    }
    expect(owToWmo(211)).toBe(95);
    expect(owToWmo(301)).toBe(53);
    expect(owToWmo(500)).toBe(61);
    expect(owToWmo(511)).toBe(66);
    expect(owToWmo(616)).toBe(69);
    expect(owToWmo(741)).toBe(45);
    expect(owToWmo(800)).toBe(0);
    expect(owToWmo(804)).toBe(3);
    expect(owToWmo(999)).toBeNull();
  });

  it('draws sleet as rain and snow together', () => {
    for (const code of [68, 69, 83, 84]) {
      const m = moodFor(code, true);
      expect(m.rain, String(code)).toBeGreaterThan(0);
      expect(m.snow, String(code)).toBeGreaterThan(0);
      expect(describeCode(code).icon).toBe('sleet');
    }
  });
});

describe('air quality', () => {
  it('scales PM2.5 on the US index at its breakpoints', () => {
    expect(usAqi({ pm2_5: 0 })).toBe(0);
    expect(usAqi({ pm2_5: 9 })).toBe(50);
    expect(usAqi({ pm2_5: 35.4 })).toBe(100);
    expect(usAqi({ pm2_5: 55.4 })).toBe(150);
    expect(usAqi({ pm2_5: 12 })).toBe(56);
  });

  it('takes the worst pollutant, with gases converted to ppb', () => {
    // 140 µg/m³ of ozone is about 71 ppb: just over the line into "Unhealthy for some".
    expect(usAqi({ pm2_5: 5, o3: 140 })).toBe(104);
    expect(usAqi({ pm2_5: 5, o3: 140, pm10: 400 })).toBe(266);
    expect(usAqi({})).toBe(0);
  });

  it('scales the European index as Open-Meteo does', () => {
    expect(euAqi({ pm2_5: 5 })).toBe(10);
    expect(euAqi({ pm2_5: 10 })).toBe(20);
    expect(euAqi({ pm2_5: 25 })).toBe(60);
    expect(euAqi({ pm2_5: 5, no2: 90 })).toBe(40);
    expect(euAqi({ o3: 2000 })).toBe(120);
  });
});

describe('the reading', () => {
  it('works out how warm it feels', () => {
    expect(apparent(25, 50, 2)).toBeCloseTo(24.8, 1);
    expect(apparent(0, 80, 8)).toBeLessThan(-7);
  });

  it('finds sunrise and sunset, and none in polar night', () => {
    // London, midsummer: about 04:43 and 21:21 BST.
    const start = Date.UTC(2026, 5, 21) - 3600_000;
    const [rise, set] = sunTimes(start, 51.5, -0.13);
    expect((rise! - start) / 60_000).toBeGreaterThan(4 * 60 + 35);
    expect((rise! - start) / 60_000).toBeLessThan(4 * 60 + 52);
    expect((set! - start) / 60_000).toBeGreaterThan(21 * 60 + 12);
    expect((set! - start) / 60_000).toBeLessThan(21 * 60 + 30);
    expect(sunTimes(Date.UTC(2026, 11, 21) - 3600_000, 78.2, 15.6)).toEqual([null, null]);
  });

  // A forecast like MET's: hourly for 60 hours from this hour, then every 6 hours to 9 days.
  const NOW = Date.UTC(2026, 11, 23, 15, 20); // 10:20 in New York
  function forecast(): Met {
    const out: MetStep[] = [];
    const start = Date.UTC(2026, 11, 23, 15);
    for (let h = 0; h < 60; h++) {
      const t = start + h * 3600_000;
      out.push({
        time: new Date(t).toISOString().replace('.000', ''),
        data: {
          instant: { details: { air_temperature: 2 + (h % 24) / 4, relative_humidity: 70, wind_speed: 4, wind_from_direction: 250, ultraviolet_index_clear_sky: h < 6 ? 1.2 : 0 } },
          next_1_hours: { summary: { symbol_code: h === 30 ? 'lightsnow' : 'cloudy' }, details: { probability_of_precipitation: h === 30 ? 60 : 10 } },
          next_6_hours: { summary: { symbol_code: 'cloudy' }, details: { air_temperature_max: 9, air_temperature_min: 1, probability_of_precipitation: 20 } },
        },
      });
    }
    for (let t = start + 60 * 3600_000; t < start + 9 * 24 * 3600_000; t += 6 * 3600_000) {
      out.push({
        time: new Date(t).toISOString().replace('.000', ''),
        data: {
          instant: { details: { air_temperature: 3 } },
          next_6_hours: { summary: { symbol_code: 'rainshowers_day' }, details: { air_temperature_max: 7, air_temperature_min: -1, probability_of_precipitation: 40 } },
        },
      });
    }
    return { properties: { timeseries: out } };
  }
  const NY = { lat: 40.71, lon: -74.01, tz: 'America/New_York' };

  it('gives the next 24 hours from this hour, in local time', () => {
    const r = buildReading(forecast(), null, NY, NOW);
    expect(r.hourly.time).toHaveLength(24);
    expect(r.hourly.time[0]).toBe('2026-12-23T10:00');
    expect(r.hourly.time[23]).toBe('2026-12-24T09:00');
    expect(r.hourly.uv_index[0]).toBe(1.2);
    expect(r.utc_offset_seconds).toBe(-5 * 3600);
  });

  it('gives 8 days from today, with highs, lows, the worst weather and sun times', () => {
    const r = buildReading(forecast(), null, NY, NOW);
    expect(r.daily.time).toEqual(['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30']);
    // Hour 30 (16:00 on the 24th in New York) has light snow.
    expect(r.daily.weather_code[1]).toBe(71);
    expect(r.daily.precipitation_probability_max[1]).toBe(60);
    expect(r.daily.weather_code[5]).toBe(81);
    expect(r.daily.temperature_2m_max[5]).toBe(7);
    expect(r.daily.temperature_2m_min[5]).toBe(-1);
    expect(r.daily.sunrise[0]).toMatch(/^2026-12-23T07:1\d$/);
    expect(r.daily.sunset[0]).toMatch(/^2026-12-23T16:3\d$/);
  });

  it('takes now from MET without OpenWeather, and from OpenWeather when it answers', () => {
    const met = buildReading(forecast(), null, NY, NOW);
    expect(met.now_from).toBe('met');
    expect(met.current.temperature_2m).toBe(2);
    expect(met.current.weather_code).toBe(3);
    expect(met.current.wind_speed_10m).toBe(14.4);
    expect(met.current.is_day).toBe(1);
    const ow = buildReading(forecast(), { weather: [{ id: 600 }], main: { temp: 1.4, feels_like: -2.1 }, wind: { speed: 5, deg: 300 } }, NY, NOW);
    expect(ow.now_from).toBe('openweather');
    expect(ow.current).toMatchObject({ temperature_2m: 1.4, apparent_temperature: -2.1, weather_code: 71, wind_speed_10m: 18, wind_direction_10m: 300 });
    const broken = buildReading(forecast(), { weather: [{ id: 12 }], main: {} }, NY, NOW);
    expect(broken.now_from).toBe('met');
  });

  /** The same forecast as MET sends it outside the Nordics: no chances of rain. */
  function noChances(): Met {
    const met = forecast();
    for (const st of met.properties.timeseries) {
      for (const k of ['next_1_hours', 'next_6_hours'] as const) delete st.data[k]?.details?.probability_of_precipitation;
    }
    return met;
  }

  it('leaves the chance of rain blank where no source gives one', () => {
    const r = buildReading(noChances(), null, NY, NOW);
    expect(r.hourly.precipitation_probability.every((c) => c === null)).toBe(true);
    expect(r.daily.precipitation_probability_max.every((c) => c === null)).toBe(true);
  });

  it('takes the chance of rain from OpenWeather’s three-hour steps where MET has none', () => {
    // 15:00 UTC is 10:00 in New York: steps ending 18:00, 21:00… UTC, rising 10% each.
    const start = Date.UTC(2026, 11, 23, 18) / 1000;
    const list = Array.from({ length: 40 }, (_, n) => ({ dt: start + n * 3 * 3600, pop: Math.min(1, n / 10) }));
    const r = buildReading(noChances(), null, NY, NOW, 'c', { list });
    // 10:00, 11:00 and 12:00 fall in the three hours to 18:00 UTC; 13:00 in the next.
    expect(r.hourly.precipitation_probability.slice(0, 5)).toEqual([0, 0, 0, 10, 10]);
    // The 24th in New York runs 05:00 UTC on the 24th to 05:00 on the 25th: steps 4 to 12.
    expect(r.daily.precipitation_probability_max[1]).toBe(100);
    expect(r.daily.precipitation_probability_max[0]).toBe(40);
    // Past OpenWeather's five days, blank again.
    expect(r.daily.precipitation_probability_max[7]).toBeNull();
  });

  it('dims MET’s clear-sky UV under cloud', () => {
    expect(throughCloud(0)).toBe(1);
    expect(throughCloud(100)).toBeCloseTo(0.25);
    expect(throughCloud(50)).toBeGreaterThan(0.9);
    const met = forecast();
    met.properties.timeseries[0].data.instant.details.cloud_area_fraction = 100;
    expect(buildReading(met, null, NY, NOW).hourly.uv_index[0]).toBe(0.3);
  });

  it('writes Fahrenheit when asked, and night after dark', () => {
    const f = buildReading(forecast(), { weather: [{ id: 800 }], main: { temp: 0, feels_like: -5 } }, NY, NOW, 'f');
    expect(f.current.temperature_2m).toBe(32);
    expect(f.current.apparent_temperature).toBe(23);
    expect(f.daily.temperature_2m_max[5]).toBe(44.6);
    expect(buildReading(forecast(), null, NY, Date.UTC(2026, 11, 24, 3)).current.is_day).toBe(0);
  });
});
