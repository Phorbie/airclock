/**
 * The widgets most designs never use. This module joins the registry in
 * schema.ts when it loads: the clock page loads it only for a design that
 * names one of these types (withWidgets), the editor and gallery always.
 */
import { LOOK, WIDGETS, type PropMap, type Values } from './schema';

export const MORE = {
  countdown: {
    label: 'Countdown',
    props: {
      label: { kind: 'text', max: 40, default: '', label: 'Label' },
      to: { kind: 'moment', default: '', label: 'Date' },
      zone: { kind: 'zone', default: 'clock', label: 'Time zone' },
      units: { kind: 'enum', options: ['auto', 'days', 'hours'], default: 'auto', label: 'Show' },
      seconds: { kind: 'bool', default: false, label: 'Seconds' },
      captions: { kind: 'bool', default: true, label: 'Unit names' },
      after: { kind: 'enum', options: ['up', 'message'], default: 'up', label: 'Afterwards' },
      done: { kind: 'text', max: 60, default: '', label: 'Message', when: (p) => p.after === 'message' },
      ...LOOK,
    },
  },
  timer: {
    label: 'Timer',
    props: {
      mode: { kind: 'enum', options: ['timer', 'pomodoro', 'stopwatch'], default: 'timer', label: 'Kind' },
      minutes: { kind: 'number', min: 1, max: 240, step: 1, default: 10, label: 'Minutes', when: (p) => p.mode === 'timer' },
      work: { kind: 'number', min: 5, max: 90, step: 5, default: 25, label: 'Focus', when: (p) => p.mode === 'pomodoro' },
      rest: { kind: 'number', min: 1, max: 30, step: 1, default: 5, label: 'Break', when: (p) => p.mode === 'pomodoro' },
      label: { kind: 'text', max: 40, default: '', label: 'Label' },
      sound: { kind: 'bool', default: true, label: 'Sound when done', when: (p) => p.mode !== 'stopwatch' },
      controls: { kind: 'bool', default: true, label: 'Buttons' },
      ...LOOK,
    },
  },
  text: {
    label: 'Text',
    props: {
      text: { kind: 'text', max: 600, lines: true, default: 'Hello', label: 'Text' },
      source: { kind: 'enum', options: ['mine', 'quotes'], default: 'mine', label: 'Lines' },
      rotate: {
        kind: 'enum', options: ['off', '10s', '30s', '1m', '5m', '1h', 'day'], default: '30s', label: 'Change every',
        when: (p) => p.source === 'quotes' || String(p.text).includes('\n'),
      },
      quote: { kind: 'bool', default: false, label: 'Quote marks' },
      measure: { kind: 'number', min: 6, max: 40, step: 1, default: 16, label: 'Line length' },
      ...LOOK,
    },
  },
  calendar: {
    label: 'Calendar',
    props: {
      zone: { kind: 'zone', default: 'clock', label: 'Time zone' },
      months: { kind: 'number', min: 1, max: 3, step: 1, default: 1, label: 'Months' },
      weekStart: { kind: 'enum', options: ['auto', 'monday', 'sunday'], default: 'auto', label: 'Week starts' },
      heading: { kind: 'bool', default: true, label: 'Month name' },
      weeks: { kind: 'bool', default: false, label: 'Week numbers' },
      outside: { kind: 'bool', default: true, label: 'Days of other months' },
      ...LOOK,
    },
  },
  timeline: {
    label: 'Day timeline',
    props: {
      zone: { kind: 'zone', default: 'clock', label: 'Time zone' },
      from: { kind: 'number', min: 0, max: 23, step: 1, default: 0, label: 'From' },
      to: { kind: 'number', min: 1, max: 24, step: 1, default: 24, label: 'Until' },
      blocks: { kind: 'text', max: 400, lines: true, default: '', label: 'Blocks' },
      daylight: { kind: 'bool', default: true, label: 'Daylight' },
      hours: { kind: 'bool', default: true, label: 'Hour labels' },
      ...LOOK,
    },
  },
  sky: {
    label: 'Sky tonight',
    props: {
      zone: { kind: 'zone', default: 'clock', label: 'Where' },
      heading: { kind: 'bool', default: true, label: 'Title' },
      golden: { kind: 'bool', default: true, label: 'Golden hour' },
      moon: { kind: 'bool', default: true, label: 'Moon' },
      planets: { kind: 'bool', default: true, label: 'Planets' },
      meteors: { kind: 'bool', default: true, label: 'Meteor showers' },
      eclipses: { kind: 'bool', default: true, label: 'Eclipses' },
      ...LOOK,
    },
  },
  solar: {
    label: 'Solar system',
    props: {
      planets: { kind: 'enum', options: ['all', 'inner'], default: 'all', label: 'Planets' },
      tilt: { kind: 'bool', default: true, label: 'Tilted view' },
      names: { kind: 'bool', default: false, label: 'Names' },
      speed: { kind: 'enum', options: ['real', 'fast'], default: 'real', label: 'Speed' },
      ...LOOK,
    },
  },
  moon: {
    label: 'Moon',
    props: {
      zone: { kind: 'zone', default: 'clock', label: 'Where' },
      caption: { kind: 'bool', default: true, label: 'Phase and next full moon' },
      ...LOOK,
    },
  },
  events: {
    label: 'Events',
    props: {
      from: { kind: 'enum', options: ['link', 'account'], default: 'link', label: 'Calendar' },
      url: { kind: 'text', max: 1000, default: '', label: 'Calendar address', when: (p) => p.from !== 'account' },
      count: { kind: 'number', min: 1, max: 10, step: 1, default: 4, label: 'How many' },
      place: { kind: 'bool', default: false, label: 'Places' },
      days: { kind: 'number', min: 1, max: 60, step: 1, default: 14, label: 'Days ahead' },
      heading: { kind: 'bool', default: true, label: 'Calendar name' },
      zone: { kind: 'zone', default: 'clock', label: 'Time zone' },
      ...LOOK,
    },
  },
  earth: {
    label: 'Day and night',
    props: {
      lights: { kind: 'bool', default: true, label: 'City lights' },
      marks: { kind: 'bool', default: true, label: 'Sun and moon' },
      here: { kind: 'bool', default: true, label: 'Mark the place' },
      zone: { kind: 'zone', default: 'clock', label: 'Where', when: (p) => !!p.here },
      ...LOOK,
    },
  },
} as const satisfies Record<string, { label: string; props: PropMap }>;

Object.assign(WIDGETS, MORE);

export type CountdownProps = Values<typeof MORE.countdown.props>;
export type TimerProps = Values<typeof MORE.timer.props>;
export type TextProps = Values<typeof MORE.text.props>;
export type CalendarProps = Values<typeof MORE.calendar.props>;
export type TimelineProps = Values<typeof MORE.timeline.props>;
export type SkyProps = Values<typeof MORE.sky.props>;
export type SolarProps = Values<typeof MORE.solar.props>;
export type MoonProps = Values<typeof MORE.moon.props>;
export type EarthProps = Values<typeof MORE.earth.props>;
export type EventsProps = Values<typeof MORE.events.props>;
