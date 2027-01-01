// One entry per customer site. Secrets and host emails stay in environment variables.
// sampleBusyDays (days of the month) only exists to make the demo calendar look lived in.
export const sites = {
  'reclusia-demo': {
    name: 'Reclusia (demo)',
    timeZone: 'America/Denver',
    hostEmailEnv: 'RECLUSIA_DEMO_HOST_EMAIL',
    cleaning: 85,
    units: {
      hermit: { name: 'The Hermit', guests: 2, price: 189, sampleBusyDays: [5, 6, 7, 18, 19] },
      fern: { name: 'Fern House', guests: 3, price: 229, sampleBusyDays: [11, 12, 13, 14] },
      ridge: { name: 'Ridge Cabin', guests: 4, price: 279, sampleBusyDays: [1, 2, 24, 25, 26] },
      lantern: { name: 'Lantern House', guests: 5, price: 309, sampleBusyDays: [3, 4, 20, 21, 22] },
      spring: { name: 'Spring Lodge', guests: 6, price: 349, sampleBusyDays: [8, 9, 15, 16] },
    },
  },
};
