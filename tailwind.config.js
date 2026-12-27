/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#EEF0FF',
          100: '#E0E3FF',
          200: '#C7CDFF',
          300: '#AEB6FF',
          400: '#98A2FF', // Signature periwinkle (FAB & Scan pill)
          500: '#5D5AD6',
          600: '#3D399C', // Signature royal indigo (Active chip & tab pill)
          700: '#322E85',
          800: '#262369',
          900: '#1B194D',
        },
        navy: {
          950: '#0F1322', // App background
          900: '#14192D', // Top/bottom bars & sidebar
          850: '#1C2337', // Cards, inputs, inactive chips
          800: '#222A40', // Elevated surfaces / hover
          700: '#2A334A', // Subtle crisp borders
          600: '#333C4F', // Placeholder surface
        },
        cyanaccent: {
          50: '#ECFEFF',
          100: '#CFFAFE',
          400: '#22C3E6',
          500: '#0EA5E9',
          600: '#0284C7',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 2px 6px rgba(0, 0, 0, 0.14), 0 8px 24px rgba(0, 0, 0, 0.2)',
        fab: '0 8px 22px -2px rgba(15, 19, 34, 0.55), 0 2px 8px rgba(152, 162, 255, 0.35)',
      },
    },
  },
  plugins: [],
};
