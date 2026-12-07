import type { Config } from 'tailwindcss';
import plugin from 'tailwindcss/plugin';
import { brand } from '../src/brand';

const color = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;
const palette = Object.fromEntries(Object.entries(brand).map(([name, hex]) => [
  `--brand-${name}`,
  hex.slice(1).match(/../g)!.map((pair) => parseInt(pair, 16)).join(' '),
]));
const tones = ['success', 'warning', 'danger', 'info', 'offline'] as const;
const stateColors = Object.fromEntries(tones.map((tone) => [tone, {
  DEFAULT: color(tone), soft: color(tone + '-soft'),
}]));
const legacyTones = { emerald: 'success', amber: 'warning', red: 'danger', sky: 'info', indigo: 'info', purple: 'offline' };
const legacyBackground = Object.fromEntries(Object.entries(legacyTones).map(([key, tone]) => [
  key, { 50: color(tone + '-soft'), 100: color(tone + '-soft') },
]));
const legacyText = Object.fromEntries(Object.entries(legacyTones).map(([key, tone]) => [
  key, Object.fromEntries([500, 600, 700, 800, 900, 950].map((shade) => [shade, color(tone)])),
]));
const borders = { 100: color('edge-soft'), 200: color('edge') };

export default {
  content: [],
  plugins: [plugin(({ addBase }) => { addBase({ ':root': palette }); })],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: color('brand-blue'), 50: color('brand-blueSoft'), 100: '#D9ECFF', 200: '#B6DAFF',
          300: '#84C2FF', 400: '#58AAFF', 500: color('brand-blue'), 600: color('brand-blueHover'),
          700: '#145EAB', 800: '#154A80', 900: '#123459', 950: color('brand-ink'),
        },
        gold: { DEFAULT: color('brand-gold'), 50: color('brand-goldSoft'), 500: color('brand-gold'), 600: color('brand-goldHover') },
        ink: color('brand-ink'), canvas: color('canvas'), surface: color('surface'), elevated: color('elevated'),
        field: { DEFAULT: color('brand-field'), card: color('brand-fieldCard') },
        heading: color('heading'), secondary: color('secondary'), muted: color('muted'),
        edge: color('edge'), focus: color('focus'), selected: color('selected'), action: color('action'),
        ...stateColors,
      },
      // Preserve purpose-specific legacy utilities, including white labels on solid surfaces.
      backgroundColor: {
        white: color('surface'), slate: { 50: color('well'), 100: color('well-strong'), 200: color('edge') },
        primary: { 50: color('blue-well') }, ...legacyBackground,
      },
      textColor: {
        slate: { 400: color('muted'), 500: color('muted'), 600: color('secondary'), 700: color('secondary'), 800: color('heading'), 900: color('heading') },
        primary: { 600: color('link'), 700: color('link'), 800: color('link'), 900: color('heading'), 950: color('heading') },
        ...legacyText,
      },
      gradientColorStops: { emerald: { 50: color('success-soft') }, sky: { 50: color('info-soft') }, white: color('surface') },
      borderColor: { slate: borders }, divideColor: { slate: borders }, ringColor: { slate: borders },
      fontFamily: { sans: ['var(--font-body)'] },
      fontSize: {
        display: ['var(--type-display)', 'var(--leading-title)'], page: ['var(--type-page)', 'var(--leading-title)'],
        section: ['var(--type-section)', 'var(--leading-title)'], card: ['var(--type-card)', 'var(--leading-title)'],
        body: ['var(--type-body)', 'var(--leading-body)'], small: ['var(--type-small)', 'var(--leading-body)'],
        caption: ['var(--type-caption)', 'var(--leading-compact)'], money: ['var(--type-money)', 'var(--leading-title)'],
      },
      borderRadius: { control: 'var(--radius-button)', input: 'var(--radius-input)', card: 'var(--radius-card)', dialog: 'var(--radius-dialog)' },
      boxShadow: { card: 'var(--shadow-card)', raised: 'var(--shadow-raised)', sticky: 'var(--shadow-nav)' },
    },
  },
} satisfies Config;
