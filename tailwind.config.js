/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#1f2933',
        paper: '#f8faf9',
        moss: '#3f6f64',
        saffron: '#d98f3f',
        cranberry: '#9d3b55',
        steel: '#49687a'
      },
      boxShadow: {
        soft: '0 16px 45px rgba(31, 41, 51, 0.08)'
      }
    }
  },
  plugins: []
}
