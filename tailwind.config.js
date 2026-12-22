import colors from 'tailwindcss/colors'

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Grises neutros, acordes al negro y plata del logo
        gray: colors.zinc,
        // Morado del logo
        primary: {
          50: '#faf5ff',
          100: '#f3e5fd',
          200: '#e6cafb',
          300: '#d3a0f7',
          400: '#b659ec',
          500: '#8b14c9', // Principal
          600: '#7409ab',
          700: '#5e078b',
          800: '#4a086c',
          900: '#35064e',
        },
        court: {
          light: '#c9a66b', // Color cancha claro
          dark: '#8b6914',  // Color cancha oscuro
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Bebas Neue', 'Impact', 'sans-serif'],
      },
      animation: {
        'bounce-slow': 'bounce 2s infinite',
        'pulse-fast': 'pulse 1s infinite',
        marquee: 'marquee 60s linear infinite',
      },
      keyframes: {
        marquee: {
          to: { transform: 'translateX(-50%)' },
        },
      },
    },
  },
  plugins: [],
}
