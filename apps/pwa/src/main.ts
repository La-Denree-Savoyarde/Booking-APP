import '../../../packages/shared/base.css'
import '../../../packages/shared/viewport'
import { createApp } from 'vue'
import { createRouter, createWebHashHistory, RouterView } from 'vue-router'
import App from './App.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/reservations', name: 'calendar', component: App },
    { path: '/carte', name: 'menu', component: App },
    { path: '/horaires', name: 'schedule', component: App },
    { path: '/simulations', redirect: { name: 'schedule' } },
    { path: '/connexion', name: 'login', component: App },
    { path: '/:pathMatch(.*)*', redirect: '/reservations' },
  ],
})

createApp(RouterView).use(router).mount('#app')
