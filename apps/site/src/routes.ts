import { pages, type Page } from './seo'

// Distinct records let Vue Router switch languages without discarding a booking draft.
export const publicPaths = (Object.keys(pages) as Page[]).flatMap((page) =>
  (['fr', 'en'] as const).map((lang) => ({
    name: page + '-' + lang,
    path: pages[page][lang][0],
    meta: { page },
  })),
)
