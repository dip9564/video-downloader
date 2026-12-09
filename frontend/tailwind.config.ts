import type { Config } from 'tailwindcss';

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Geist Sans', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Bricolage Grotesque', 'Geist Sans', 'system-ui', 'sans-serif'],
      },
      colors: {
        bg: 'var(--bg)',
        surface: {
          DEFAULT: 'var(--surface)',
          2: 'var(--surface-2)',
        },
        border: {
          DEFAULT: 'var(--border)',
          strong: 'var(--border-strong)',
        },
        ink: {
          DEFAULT: 'var(--text)',
          2: 'var(--text-2)',
          3: 'var(--text-3)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          hover: 'var(--accent-hover)',
          tint: 'var(--accent-tint)',
          fg: 'var(--on-accent)',
        },
        success: {
          DEFAULT: 'var(--success)',
          fg: 'var(--on-success)',
        },
        error: 'var(--error)',
        warning: 'var(--warning)',
      },
      borderRadius: {
        card: '14px',
        control: '12px',
        chip: '8px',
        sheet: '20px',
      },
      boxShadow: {
        card: 'var(--card-shadow)',
      },
    },
  },
  plugins: [],
} satisfies Config;
