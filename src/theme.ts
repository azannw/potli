// Near-black with a faint cool tint, three greys of text, hairlines between rows.
// One colour that is not grey: warn, used only for "over budget" and delete.
export const C = {
  bg: '#111215', // page
  s1: '#18191d', // sheets, grouped settings, keypad keys
  s2: '#202226', // tiles inside sheets, tracks
  line: '#25272c', // hairlines
  line2: '#33363c', // outlines, axis, grab handle
  line3: '#3d4048', // lines that must read at a glance: under the totals and each day
  fg: '#ececee', // text, the + button, chosen states
  fg2: '#a2a5ac', // secondary text, text actions
  fg3: '#7a7e86', // labels and meta (4.6:1 on bg)
  on: '#111215', // text on fg
  warn: '#e08b7f',
  income: '#60a5fa', // money in: income, what you get back
  expense: '#f87171', // money out: expenses, what you owe, a balance below zero
  scrim: 'rgba(0,0,0,0.6)',
};

export const F = {
  regular: 'Geist-Regular',
  medium: 'Geist-Medium',
  semibold: 'Geist-SemiBold',
  bold: 'Geist-Bold',
};

// Greys for chart slices, light to dark; the biggest slice gets the lightest.
export const GREYS = ['#ececee', '#c4c6cb', '#a2a5ac', '#868a92', '#6e7279', '#5a5e65', '#4a4d53', '#3c3f44'];
