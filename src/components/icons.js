const paths = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  heart:
    '<path d="M20.8 4.6a5.4 5.4 0 0 0-7.6 0L12 5.8l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6L12 21l8.8-8.8a5.4 5.4 0 0 0 0-7.6Z"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  home: '<path d="m3 10 9-7 9 7v11h-6v-7H9v7H3z"/>',
  moon: '<path d="M21 13a9 9 0 1 1-10-10 7 7 0 0 0 10 10Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2m10-10 2-2"/>',
  share:
    '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 11 6-4m-6 7 6 4"/>',
};
export const Icon = {
  props: ['name'],
  computed: {
    path() {
      return paths[this.name] || paths.pin;
    },
  },
  template:
    '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" v-html="path"></svg>',
};
const drawings = {
  plus: 'M5 12h14M12 5v14',
  user: 'M4 21a8 7 0 0 1 16 0M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  filter: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
  shop: 'M3 10l2-7h14l2 7q-3 5-6 0-3 5-6 0-3 5-6 0m2 3v8h14v-8m-9 8v-6h4v6',
  cart: 'M2 3h3l3 13h11l2-9H6m4 13h.5m7 0h.5',
  food: 'M4 3v6a3 3 0 0 0 6 0V3M7 3v18m12 0V3q-5 2-5 11h5',
  cross: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  bread: 'M3 17Q-1 10 7 9q5-7 10 0 8 1 4 8l-4-2-2 3H9l-2-3zM7 9l2 9m8-9-2 9',
  tool: 'M21 7a6 6 0 0 1-8 7l-7 7a2.5 2.5 0 0 1-3-3l7-7a6 6 0 0 1 7-8l-4 4 4 4z',
  shirt: 'M9 3q3 6 6 0l7 4-3 5-2-1v10H7V11l-2 1-3-5z',
  leaf: 'M20 3C19 8 1 3 5 17q14 9 15-14M3 21l12-11',
  pet: 'M7 14q5-8 10 0 7 9-5 6-12 3-5-6M4 9v1m5-6v2m6-2v2m5 3v1',
  wifi: 'M2 8q10-9 20 0M5 12q7-6 14 0m-11 4q4-4 8 0m-4 4h.1',
  screen: 'M3 4h18v12H3zm9 12v4m-4 0h8',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.3',
};
for (const [name, d] of Object.entries(drawings)) paths[name] = '<path d="' + d + '"/>';
