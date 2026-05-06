import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx}",
  ],
  // Clases usadas solo en strings en lib/social/profileRingColor.ts (antes fuera de `content`)
  safelist: [
    'ring-1',
    'ring-2',
    'ring-gray-300',
    'ring-blue-400',
    'ring-blue-500',
    'ring-pink-400',
    'ring-pink-500',
    'ring-purple-400',
    'ring-purple-500',
    'border',
    'border-2',
    'border-white',
  ],
  theme: {
    extend: {
      colors: {
        // Color rosa principal de Liverpool
        'brand-pink': '#E3127D',
        // Colores rosa tipo Liverpool
        liverpool: {
          50: '#fef2f2',
          100: '#fde8e8',
          200: '#fbd5d5',
          300: '#f8b4b4',
          400: '#f48484',
          500: '#ef4444',
          600: '#e11d48', // Rosa Liverpool principal
          700: '#be185d',
          800: '#9f1239',
          900: '#881337',
        },
        primary: {
          50: '#fdf2f8',
          100: '#fce7f3',
          200: '#fbcfe8',
          300: '#f9a8d4',
          400: '#f472b6',
          500: '#ec4899', // Rosa primario
          600: '#db2777',
          700: '#be185d',
          800: '#9f1239',
          900: '#831843',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        blink: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.3' },
        },
        // Fade in desde abajo
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        // Fade in desde arriba
        'fade-down': {
          '0%': { opacity: '0', transform: 'translateY(-20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        // Fade in desde izquierda
        'fade-left': {
          '0%': { opacity: '0', transform: 'translateX(-20px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        // Fade in desde derecha
        'fade-right': {
          '0%': { opacity: '0', transform: 'translateX(20px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        // Scale in (para cards/modals)
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.95)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        // Skeleton shimmer para loading
        'shimmer': {
          '0%': { backgroundPosition: '-1000px 0' },
          '100%': { backgroundPosition: '1000px 0' },
        },
        /** Regalos en feed: solo transform (compositor), impacto mínimo en rendimiento */
        'gift-float': {
          '0%, 100%': { transform: 'translateY(0) scale(1)' },
          '50%': { transform: 'translateY(-2px) scale(1.04)' },
        },
        /** Luces rifa (solo opacity → compositor, sin parpadeo por blur/scale en masa) */
        'rifa-bulb': {
          '0%, 100%': { opacity: '0.42' },
          '50%': { opacity: '1' },
        },
      },
      animation: {
        blink: 'blink 1.5s ease-in-out infinite',
        'fade-up': 'fade-up 0.5s ease-out',
        'fade-down': 'fade-down 0.5s ease-out',
        'fade-left': 'fade-left 0.5s ease-out',
        'fade-right': 'fade-right 0.5s ease-out',
        'scale-in': 'scale-in 0.3s ease-out',
        'shimmer': 'shimmer 2s infinite linear',
        'gift-float': 'gift-float 2.8s ease-in-out infinite',
        'rifa-bulb': 'rifa-bulb 2.8s ease-in-out infinite',
      },
      boxShadow: {
        'soft': '0 4px 20px -2px rgba(0, 0, 0, 0.05)',
        'glow': '0 0 15px rgba(227, 18, 125, 0.3)',
      },
    },
  },
  plugins: [
    require('@tailwindcss/typography'),
  ],
};
export default config;
