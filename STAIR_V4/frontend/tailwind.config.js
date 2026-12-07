/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        serif: ['"Source Serif 4"', 'Georgia', 'Cambria', 'Times New Roman', 'serif'],
        sans: ['"Inter"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        canvas: '#F9F8F6',
        surface: '#FFFFFF',
        sidebar: '#F2F0EC',
        ink: {
          DEFAULT: '#14171A',
          secondary: '#4B5260',
          muted: '#747C8B',
        },
        border: {
          DEFAULT: '#E5E2DC',
          strong: '#D1CCC2',
        },
        accent: {
          DEFAULT: '#1E3A8A',
          hover: '#172E6E',
          soft: '#EEF2FF',
          border: '#C7D2FE',
        },
      },
      animation: {
        'fade-up': 'fadeUp 240ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'pulse-subtle': 'pulseSubtle 2.4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        pulseSubtle: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.45' },
        },
      },
    },
  },
  plugins: [],
};
