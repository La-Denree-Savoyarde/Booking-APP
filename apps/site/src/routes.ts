import { pages } from './seo'

// Distinct records let Vue Router switch languages without discarding a booking draft.
export const publicPaths = (['home', 'dishes', 'booking'] as const).flatMap(page =>
  (['fr', 'en'] as const).map(lang => ({
    name: page + '-' + lang,
    path: pages[page][lang][0],
    meta: { page },
  })),
)
