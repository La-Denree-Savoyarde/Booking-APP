import { IonicVue } from '@ionic/vue'
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { createApp, h, type Component } from 'vue'
import '@ionic/vue/css/core.css'
import '@ionic/vue/css/normalize.css'
import '@ionic/vue/css/structure.css'
import '@ionic/vue/css/typography.css'
import { createRouter, createWebHashHistory, RouterView } from 'vue-router'
// Les liens envoyés par le serveur utilisent un chemin sans fragment.
if (/^\/cancel\/[a-f0-9-]{36}\/?$/i.test(location.pathname)) {
  history.replaceState(null, '', '/#' + location.pathname)
}

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/reserver', component: () => import('./views/PublicBooking.vue') },
    { path: '/cancel/:token', component: () => import('./views/PublicBooking.vue') },
    { path: '/', name: 'home', component: () => import('./views/Restaurant.vue') },
    { path: '/plats', name: 'dishes', component: () => import('./views/Restaurant.vue') },
    { path: '/lieu', alias: '/acces', redirect: { name: 'home', hash: '#visit-title' } },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

createApp({ render: () => h(RouterView, undefined, { default: ({ Component, route }: { Component: Component; route: RouteLocationNormalizedLoaded }) => Component && h(Component, { key: route.path.startsWith('/cancel/') ? route.path : undefined }) }) }).use(IonicVue).use(router).mount('#app')
