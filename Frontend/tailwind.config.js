import colors from 'tailwindcss/colors';

// Delete deprecated color aliases directly so their warning getters are not triggered
delete colors.lightBlue;
delete colors.warmGray;
delete colors.trueGray;
delete colors.coolGray;
delete colors.blueGray;

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    colors: {
      ...colors,
      blue: {
        50: '#eff4fb',
        100: '#dce7f5',
        200: '#bfd1e9',
        300: '#9cb8d9',
        400: '#7398c4',
        450: '#5f87b7',
        500: '#4c78ab',
        600: '#3b6291',
        700: '#2d4d78',
        750: '#27456f',
        800: '#223e66',
        850: '#1e3a62',
        900: '#1a365f',
        950: '#10284b',
        955: '#000320',
      },
      yellow: {
        50: '#fff9e6',
        100: '#fff2bf',
        200: '#ffe580',
        300: '#fdd74a',
        350: '#f9d03d',
        400: '#fdc306',
        450: '#fdc306',
        455: '#fdc306',
        500: '#e0aa00',
        550: '#ca9800',
        600: '#b48700',
        700: '#8a6800',
        750: '#7a5c00',
        800: '#695000',
        900: '#4d3a00',
        950: '#302400',
        955: '#1f1700',
      },
      slate: {
        50: '#f7f7f7',
        55: '#f3f3f3',
        100: '#f0f0f0',
        150: '#ececec',
        200: '#e9e9e9',
        300: '#d2d2d2',
        350: '#b6b6b6',
        400: '#9b9b9b',
        450: '#808080',
        500: '#666666',
        505: '#666666',
        550: '#5c5c5c',
        600: '#525252',
        605: '#525252',
        650: '#484848',
        700: '#3d3d3d',
        750: '#353535',
        800: '#2d2d2d',
        805: '#292929',
        850: '#252525',
        880: '#242424',
        900: '#232323',
        950: '#171717',
        955: '#000320',
      },
      emerald: {
        ...colors.emerald,
        450: '#22c55e',
        455: '#22c55e',
        955: '#052e16',
      },
      green: {
        ...colors.green,
        455: '#22c55e',
        850: '#166534',
      },
      red: {
        ...colors.red,
        450: '#f87171',
        650: '#dc2626',
        655: '#dc2626',
        955: '#450a0a',
      },
      purple: {
        ...colors.purple,
        450: '#c084fc',
      },
      indigo: {
        ...colors.indigo,
        650: '#4f46e5',
        850: '#312e81',
        955: '#1e1b4b',
      },
      orange: {
        ...colors.orange,
        450: '#fb923c',
        955: '#431407',
      },
    },
    extend: {
      fontFamily: {
        sans: ['Nunito Sans', 'sans-serif'],
        display: ['Quicksand', 'Nunito Sans', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
