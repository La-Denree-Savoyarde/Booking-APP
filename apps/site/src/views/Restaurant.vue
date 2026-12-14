<script setup lang="ts">
import { inject, computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { allowMotion } from '../../../../packages/shared/transition'
import { vFlyout } from '../../../../packages/shared/flyout'
import { useRoute } from 'vue-router'
import { bookOutline, calendarOutline, locationOutline, menuOutline } from 'ionicons/icons'
import Icon from '../../../../packages/shared/Icon.vue'
import Picture from '../components/Picture.vue'
import { menu, hours, synced, type Snapshot } from '../snapshot'
import { getSchedule } from '../../../../packages/shared/api'
import { listPublicMenu } from '../../../../packages/shared/menuApi'
import LanguageButton from '../components/LanguageButton.vue'
import SiteLegalLinks from '../components/SiteLegalLinks.vue'
import { t, pathFor } from '../publicLanguage'
import { focusAndScroll } from '../focusAndScroll'
import RestaurantHome from './RestaurantHome.vue'
import RestaurantMenu from './RestaurantMenu.vue'
import RestaurantFaq from './RestaurantFaq.vue'

const route = useRoute()
const snapshot = inject<Snapshot | null>('snapshot', null)
const items = snapshot ? ref(snapshot.items ?? []) : menu
const schedule = snapshot ? ref(snapshot.schedule) : hours
const freshness = computed(() => {
  if (!failed.value) return ''
  const updated = synced[route.meta.page === 'dishes' ? 'dishes' : 'home']
  return updated
    ? t('Dernière mise à jour le ', 'Last updated ') +
        new Date(updated).toLocaleString(t('fr-FR', 'en-GB'), {
          timeZone: 'Europe/Paris',
          dateStyle: 'short',
          timeStyle: 'short',
        })
    : ''
})
let controller: AbortController | undefined
const loading = ref(false)
const failed = ref(false)
let revision = 0
async function load() {
  controller?.abort()
  controller = new AbortController()
  const id = ++revision
  failed.value = false
  loading.value = true
  try {
    if (route.meta.page === 'dishes') {
      const data = await listPublicMenu(controller.signal)
      if (id === revision) synced.dishes = Date.now()
      if (id === revision)
        items.value = data
          .filter((x) => x.is_visible)
          .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
    } else if (route.meta.page === 'home') {
      const data = await getSchedule(controller.signal)
      if (id === revision) {
        schedule.value = data
        synced.home = Date.now()
      }
    }
  } catch {
    if (id === revision) failed.value = true
  } finally {
    if (id === revision) loading.value = false
  }
}
watch(() => route.meta.page, load)
onMounted(() => {
  void load()
  window.addEventListener('online', load)
})
onUnmounted(() => {
  revision++
  controller?.abort()
  window.removeEventListener('online', load)
})
watch(
  () => route.fullPath,
  async () => {
    if (route.meta.page !== 'home' || route.hash !== '#visit-title') return
    await nextTick()
    focusAndScroll('visit-title')
  },
  { immediate: true, flush: 'post' },
)
</script>
<template>
  <div class="paper restaurant-page" :key="String(route.meta.page)">
    <a class="skip-link" href="#restaurant-content" @click.prevent="focusAndScroll('restaurant-content')">{{
      t('Aller au contenu', 'Skip to content')
    }}</a>
    <header class="site-header" :class="{ 'on-photo': route.meta.page === 'home' }">
      <RouterLink
        :view-transition="allowMotion()"
        class="brand"
        :to="pathFor('home')"
        :aria-label="t('La Denrée Savoyarde, accueil', 'La Denrée Savoyarde, home')"
      >
        <span class="logo" aria-hidden="true"><Picture name="logo" sizes="200px" /></span>
      </RouterLink>
      <div class="header-actions">
        <LanguageButton />
        <details v-flyout class="site-menu" :key="String(route.meta.page)">
          <summary :aria-label="t('Ouvrir le menu', 'Open navigation')"><Icon :icon="menuOutline" /></summary>
          <div>
            <RouterLink :view-transition="allowMotion()" :to="pathFor('dishes')">{{
              t('La carte', 'Menu')
            }}</RouterLink>
            <RouterLink :view-transition="allowMotion()" :to="pathFor('faq')">{{
              t('Questions fréquentes', 'FAQ')
            }}</RouterLink>
            <RouterLink
              :view-transition="allowMotion()"
              :to="{ path: pathFor('home'), hash: '#visit-title' }"
              >{{ t('Nous trouver', 'Find us') }}</RouterLink
            >
            <RouterLink :view-transition="allowMotion()" :to="pathFor('booking')">{{
              t('Réserver une table', 'Book a table')
            }}</RouterLink>
          </div>
        </details>
      </div>
    </header>
    <main id="restaurant-content" tabindex="-1" :class="{ shell: route.meta.page !== 'home' }">
      <RestaurantHome
        v-if="route.meta.page === 'home'"
        :schedule="schedule"
        :updated="snapshot?.updated"
        :loading="loading"
        :failed="failed"
        :freshness="freshness"
        @retry="load"
      />
      <RestaurantFaq v-else-if="route.meta.page === 'faq'" />
      <RestaurantMenu
        v-else
        :items="items"
        :loading="loading"
        :failed="failed"
        :freshness="freshness"
        @retry="load"
      />
    </main>
    <footer class="wrap footer">
      <RouterLink :view-transition="allowMotion()" class="brand" :to="pathFor('home')"
        ><span class="logo" aria-hidden="true"><Picture name="logo" sizes="200px" /></span>La Denrée
        Savoyarde</RouterLink
      >
      <RouterLink :view-transition="allowMotion()" :to="pathFor('dishes')">{{
        t('La carte', 'Menu')
      }}</RouterLink>
      <RouterLink :to="pathFor('faq')">{{ t('Questions fréquentes', 'FAQ') }}</RouterLink>
      <RouterLink :view-transition="allowMotion()" :to="{ path: pathFor('home'), hash: '#visit-title' }">{{
        t('Nous trouver', 'Find us')
      }}</RouterLink>
      <SiteLegalLinks />
    </footer>
    <nav class="dock" :aria-label="t('Accès rapides', 'Quick links')">
      <RouterLink :view-transition="allowMotion()" :to="pathFor('dishes')"
        ><Icon :icon="bookOutline" />{{ t('Carte', 'Menu') }}</RouterLink
      >
      <RouterLink :view-transition="allowMotion()" :to="{ path: pathFor('home'), hash: '#visit-title' }"
        ><Icon :icon="locationOutline" />{{ t('Nous trouver', 'Find us') }}</RouterLink
      >
      <RouterLink :view-transition="allowMotion()" class="cta" :to="pathFor('booking')"
        ><Icon :icon="calendarOutline" />{{ t('Réserver', 'Book') }}</RouterLink
      >
    </nav>
  </div>
</template>
<style src="../assets/restaurant.css"></style>
