import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createRouter, createMemoryHistory } from 'vue-router'
import Restaurant from './src/views/Restaurant.vue'
import SiteInformation from './src/views/SiteInformation.vue'
import SiteLegalLinks from './src/components/SiteLegalLinks.vue'
import { publicPaths } from './src/routes'
import { english } from './src/publicLanguage'
import { pages, brand, bookingCopy, origin, head } from './src/seo'
import { listPublicMenu } from '../../packages/shared/menuApi'
import { getSchedule } from '../../packages/shared/api'

import { phone, visitingAddress } from './src/contact'
export { phone, visitingAddress, origin, head, pages, brand }
export { faq } from './src/seo'

async function optional(label, read, fallback) {
  try {
    return await read(AbortSignal.timeout(7000))
  } catch (error) {
    console.warn('Prerender fallback for', label, error.message)
    return fallback
  }
}

export async function snapshot() {
  const [menu, schedule] = await Promise.all([
    optional('menu', listPublicMenu, []),
    optional('hours', getSchedule, undefined),
  ])
  return {
    updated: Date.now(),
    items: menu,
    schedule,
  }
}

export async function render(page, lang, data) {
  english.value = lang === 'en'
  const other = english.value ? 'fr' : 'en'
  if (page === 'booking') {
    const { heading, intro, confirmation, conditions } = bookingCopy[lang]
    const content = h('main', [
      h('h1', heading),
      h('p', intro),
      h('p', confirmation),
      h('p', conditions),
      h(
        'p',
        english.value
          ? 'Enable JavaScript to request a table online, or call the restaurant.'
          : 'Activez JavaScript pour réserver en ligne ou appelez le restaurant.',
      ),
      h('a', { href: phone.href }, english.value ? phone.international : phone.national),
      h('p', [h('a', { href: pages.dishes[lang][0] }, english.value ? 'Menu' : 'La carte')]),
    ])
    return renderToString(
      h('div', { class: 'static-booking' }, [
        h('header', [
          h('a', { href: pages.home[lang][0] }, brand),
          ' ',
          h('a', { href: pages.booking[other][0], hreflang: other }, other.toUpperCase()),
        ]),
        content,
        h('footer', [h(SiteLegalLinks)]),
      ]),
    )
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: publicPaths.map((route) => ({ ...route, component: Restaurant })),
  })
  const view = page === 'legal' || page === 'privacy' ? SiteInformation : Restaurant
  const app = createSSRApp(view).provide('snapshot', data).use(router)
  await router.push(pages[page][lang][0])
  await router.isReady()
  return renderToString(app)
}
