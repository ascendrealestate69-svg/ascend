// Builds /assets/site.css in GitHub Actions (replaces the Tailwind CDN script, which is slow and not meant for production).
// Colours, font and shadows copied from the config that index.html used with the CDN.
module.exports = {
  darkMode: 'class',
  content: [
    './*.html',
    './properties/**/*.html',
    './en/**/*.html',
    './guides/**/*.html',
    './about/**/*.html',
    './scripts/**/*.mjs',
    './*.js',
  ],
  theme: {
    extend: {
      colors: {
        ascend: {
          green: '#34FE71',
          greenHover: '#22C55E',
          dark: '#0E1217',
          card: '#161B22',
          cardBorder: '#21262D',
          accent: '#1C2128',
          muted: '#8B949E',
        },
      },
      fontFamily: { sans: ['Cairo', 'sans-serif'] },
      boxShadow: {
        'neon-glow': '0 0 25px rgba(52, 254, 113, 0.25)',
        'neon-sm': '0 0 10px rgba(52, 254, 113, 0.2)',
      },
    },
  },
};
