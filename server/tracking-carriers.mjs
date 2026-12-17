export const TRACKING_CARRIERS = {
  'Venice Logística': { path: '/rastreamento/' },
  'RodoIpa Transportes': {
    path: '/rodoipa/',
    theme: 'rodoipa',
    logoWidth: 325,
    logoHeight: 63,
    eyebrow: 'Rastreamento de encomendas',
    urlSetting: 'RODOIPA_TRACKING_PAGE_URL',
  },
  Javlog: {
    path: '/javlog/',
    theme: 'javlog',
    logoWidth: 237,
    logoHeight: 52,
    urlSetting: 'JAVLOG_TRACKING_PAGE_URL',
  },
};

export function trackingCarrier(name) {
  return Object.hasOwn(TRACKING_CARRIERS, name) ? TRACKING_CARRIERS[name] : undefined;
}
