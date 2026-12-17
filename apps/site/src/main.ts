import '../../../packages/shared/base.css'
import '../../../packages/shared/viewport'
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { createApp, createSSRApp, h, nextTick, type Component } from 'vue'
import { createRouter, createWebHistory, RouterView } from 'vue-router'
import { english } from './publicLanguage'
import { head, type Page } from './seo'
import { publicPaths } from './routes'

// Keep previously shared hash links working.
if (location.hash.startsWith('#/')) {
  const legacy = location.hash.slice(1)
  if (/^\/(?!\/)/.test(legacy)) history.replaceState(null, '', location.origin + legacy)
}
const restaurant = () => import('./views/Restaurant.vue')
const booking = () => import('./views/PublicBooking.vue')
const siteInformation = () => import('./views/SiteInformation.vue')
const publicViews = {
  home: restaurant,
  dishes: restaurant,
  faq: restaurant,
  booking,
  legal: siteInformation,
  privacy: siteInformation,
}
const router = createRouter({
  scrollBehavior(to, from, saved) {
    if (saved) return saved
    if (!to.hash && to.meta.page !== from.meta.page) return { top: 0 }
  },
  history: createWebHistory(),
  routes: [
    ...publicPaths.map((route) => ({ ...route, component: publicViews[route.meta.page] })),
    { path: '/cancel/:token', meta: { page: 'cancel' }, component: booking },
    { path: '/en/cancel/:token', meta: { page: 'cancel' }, component: booking },
    { path: '/lieu', alias: '/acces', redirect: '/#visit-title' },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})
router.afterEach((route, previous, failure) => {
  if (failure) return
  const lang = route.path.startsWith('/en') ? 'en' : 'fr'
  english.value = lang === 'en'
  document.documentElement.lang = lang
  if (previous.name && route.meta.page !== previous.meta.page && !route.hash) {
    void nextTick(() => {
      const main = document.querySelector('main')
      main?.setAttribute('tabindex', '-1')
      main?.focus({ preventScroll: true })
    })
  }
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', route.meta.page === 'home' ? '#372319' : '#f5eddf')
  document.head
    .querySelectorAll(
      'title,meta[name=description],meta[name=robots],meta[name=referrer],meta[property^="og:"],meta[name^="twitter:"],link[rel=canonical],link[hreflang],script[type="application/ld+json"]',
    )
    .forEach((node) => node.remove())
  document.head.insertAdjacentHTML('beforeend', head(route.meta.page as Page | 'cancel', lang))
})
// Booking and cancellation have deliberately different no-JS fallbacks.
const initial = document.getElementById('public-data')
const bootstrap = initial?.dataset.path === location.pathname ? createSSRApp : createApp
const app = bootstrap({
  render: () =>
    h(RouterView, undefined, {
      default: ({ Component, route }: { Component: Component; route: RouteLocationNormalizedLoaded }) =>
        Component && h(Component, { key: route.params.token || undefined }),
    }),
})
app.use(router)
router.isReady().then(() => {
  const root = document.getElementById('app')!
  app.mount(root)
  root.setAttribute('data-v-app', '')
})
