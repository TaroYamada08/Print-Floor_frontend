/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#e7f4ed',
          100: '#e7f4ed',
          200: '#cfe4d6',
          500: '#43876a',
          600: '#176d4b',
          700: '#0f583b',
          800: '#123f30',
          900: '#17221e',
        },
        surface: '#f5f7f5',
        ink: '#17221e',
        muted: '#718078',
        line: '#e5eae6',
      },
      fontFamily: {
        sans: ['"DM Sans"', 'Segoe UI', 'sans-serif'],
        display: ['Manrope', '"DM Sans"', 'sans-serif'],
      },
      boxShadow: {
        card: '0 12px 40px rgba(23, 34, 30, 0.04)',
      },
      borderRadius: {
        card: '15px',
      },
    },
  },
  plugins: [],
};
