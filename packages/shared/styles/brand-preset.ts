import type { Config } from 'tailwindcss';

const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const primary = {
  DEFAULT: '#3396FF', 50: '#EDF6FF', 100: '#D9ECFF', 200: '#B6DAFF',
  300: '#84C2FF', 400: '#58AAFF', 500: '#3396FF', 600: '#1B7FE8',
  700: '#145EAB', 800: '#154A80', 900: '#123459', 950: '#0B1F3A',
};

const neutralBorders = { 100: token('edge-soft'), 200: token('edge') };

export default {
  content: [],
  theme: {
    extend: {
      colors: {
        primary,
        gold: { DEFAULT: '#FFCB30', 50: '#FFFBEA', 500: '#FFCB30', 600: '#E5AE0B' },
        ink: '#0B1F3A',
        canvas: token('canvas'),
        surface: token('surface'),
        field: { DEFAULT: '#0B111B', card: '#131C2B' },
      },
      // Legacy subpages use these utilities for their panels, borders and copy.
      // Bind by purpose so white lettering stays white when a white panel turns dark.
      backgroundColor: {
        white: token('surface'),
        slate: { 50: token('well'), 100: token('well-strong'), 200: token('edge') },
        primary: { 50: token('blue-well') },
      },
      textColor: {
        slate: {
          400: token('muted'), 500: token('muted'), 600: token('secondary'),
          700: token('secondary'), 800: token('heading'), 900: token('heading'),
        },
        primary: {
          600: token('link'), 700: token('link'), 800: token('link'),
          900: token('heading'), 950: token('heading'),
        },
      },
      borderColor: { slate: neutralBorders },
      divideColor: { slate: neutralBorders },
      ringColor: { slate: neutralBorders },
      fontFamily: { sans: ['Vazirmatn', 'Tahoma', 'sans-serif'] },
      boxShadow: {
        card: '0 4px 20px -8px rgb(11 31 58 / .15)',
        sticky: '0 8px 32px -8px rgb(11 31 58 / .24)',
      },
    },
  },
} satisfies Config;
