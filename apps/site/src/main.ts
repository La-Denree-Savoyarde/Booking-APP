import { IonicVue } from '@ionic/vue'
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { createApp, h, type Component } from 'vue'
import '@ionic/vue/css/core.css'
import '@ionic/vue/css/normalize.css'
import '@ionic/vue/css/structure.css'
import '@ionic/vue/css/typography.css'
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
const publicViews = { home: restaurant, dishes: restaurant, booking, legal: siteInformation, privacy: siteInformation }
const router = createRouter({
  history: createWebHistory(),
  routes: [
    ...publicPaths.map(route => ({ ...route, component: publicViews[route.meta.page] })),
    { path: '/cancel/:token', meta: { page: 'cancel' }, component: booking },
    { path: '/en/cancel/:token', meta: { page: 'cancel' }, component: booking },
    { path: '/lieu', alias: '/acces', redirect: '/#visit-title' },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})
router.afterEach((route, _, failure) => {
  if (failure) return
  const lang = route.path.startsWith('/en') ? 'en' : 'fr'
  english.value = lang === 'en'
  document.documentElement.lang = lang
  document.head.querySelectorAll('title,meta[name=description],meta[name=robots],meta[name=referrer],meta[property^="og:"],meta[name^="twitter:"],link[rel=canonical],link[hreflang],script[type="application/ld+json"]').forEach(node => node.remove())
  document.head.insertAdjacentHTML('beforeend', head(route.meta.page as Page | 'cancel', lang))
})
const app = createApp({
  render: () => h(RouterView, undefined, {
    default: ({ Component, route }: { Component: Component; route: RouteLocationNormalizedLoaded }) =>
      Component && h(Component, { key: route.params.token || undefined }),
  }),
})
app.use(IonicVue).use(router)
router.isReady().then(() => app.mount('#app'))
