const env = import.meta.env as unknown as {
  VITE_TELEMETRY_ENABLED?: string
  VITE_TELEMETRY_ENDPOINT?: string
  VITE_APP_VERSION?: string
}

export default {
  backdropBaseUrl: '/poster-image/w1280',
  posterBaseUrl: '/poster-image/w300_and_h450_bestv2',
  sourceCodeUrl: 'https://github.com/gnovotny/nothing-to-watch',
  tmdbUrl: 'https://themoviedb.org',
  tmdbFilmBaseUrl: 'https://www.themoviedb.org/movie/',
  imdbFilmBaseUrl: 'https://imdb.com/title/',
  contactEmail: '96j0o1ivb@mozmail.com',
  disableUI: false,
  telemetry: {
    enabled:
      env?.VITE_TELEMETRY_ENABLED === '1' ||
      env?.VITE_TELEMETRY_ENABLED === 'true',
    endpoint: env?.VITE_TELEMETRY_ENDPOINT || undefined,
    appVersion: env?.VITE_APP_VERSION || undefined,
  },
}
