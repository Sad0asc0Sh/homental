import type { Config } from 'tailwindcss';
import brand from '../../packages/shared/styles/brand-preset';

export default {
  presets: [brand],
  darkMode: ['selector', '[data-field-mode="dark"]'],
  content: ['./src/**/*.{ts,tsx}', '../../packages/shared/src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
} satisfies Config;
