import { IonicVue } from '@ionic/vue'
import { createApp } from 'vue'
import '@ionic/vue/css/core.css'
import '@ionic/vue/css/normalize.css'
import '@ionic/vue/css/structure.css'
import '@ionic/vue/css/typography.css'
import { createRouter, createWebHashHistory, RouterView } from 'vue-router'
import App from './App.vue'

// Les liens envoyés par le serveur utilisent un chemin sans fragment.
if (/^\/cancel\/[a-f0-9-]{36}\/?$/i.test(location.pathname)) {
  history.replaceState(null, '', '/#' + location.pathname)
}

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/reserver', component: () => import('./PublicBooking.vue') },
    { path: '/cancel/:token', component: () => import('./PublicBooking.vue') },
    { path: '/', redirect: { name: 'calendar' } },
    { path: '/reservations', name: 'calendar', component: App },
    { path: '/carte', name: 'menu', component: App },
    { path: '/horaires', name: 'schedule', component: App },
    { path: '/simulations', redirect: { name: 'schedule' } },
    { path: '/connexion', name: 'login', component: App },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

createApp(RouterView).use(IonicVue).use(router).mount('#app')
