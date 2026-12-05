/** Token warna Coach Apy (PRD Update, bagian Arah desain UI). */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        panel: '#0D1526',
        raised: '#14203A',
        line: '#1F2E4D',
        primary: '#2F80FF',
        'primary-glow': '#5AA9FF',
        'accent-cyan': '#22D3EE',
        'team-red': '#FF4D5E',
        success: '#3DDC97',
        warning: '#F5B942',
        main: '#E6EDF7',
        dim: '#8A9BB8',
      },
      // hanya sebagai latar: nama "base" di colors akan bentrok dengan ukuran font text-base
      backgroundColor: { base: '#070B14' },
      fontFamily: {
        display: ['"Chakra Petch"', 'system-ui', 'sans-serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        lock: { '0%': { opacity: '0', transform: 'scale(1.06)' }, '100%': { opacity: '1', transform: 'scale(1)' } },
        turn: { '0%': { opacity: '0.4', transform: 'translateY(-3px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
      },
      animation: {
        lock: 'lock 200ms ease-out',
        turn: 'turn 180ms ease-out',
      },
    },
  },
  plugins: [],
};
