<script setup lang="ts">
import { inject, computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { bookOutline, calendarOutline, locationOutline, menuOutline, navigateOutline } from 'ionicons/icons'
import homeReference from '../assets/home-reference.jpg'
import logoPhoto from '../assets/logo-denree.png'
import poyaFrieze from '../assets/frise-poya.png'
import heroReference from '../assets/tous-fondus-reference.jpg'
import winePhoto from '../assets/wine.jpg'
import beerPhoto from '../assets/beer.jpg'
import teaPhoto from '../assets/tea.jpg'
import { IonApp, IonPage, IonContent, IonIcon } from '@ionic/vue'
import { getSchedule, type PublicSchedule } from '../../../../packages/shared/api'
import { listPublicMenu, type MenuItem } from '../../../../packages/shared/menuApi'
import { categories, categoryOf, type Category } from '../../../../packages/shared/menuOrder'
import LanguageButton from '../components/LanguageButton.vue'
import { address as restaurantAddress, coordinates, faq } from '../seo'
import { t, english, pathFor } from '../publicLanguage'
const route = useRoute()
const snapshot = inject<{ items: MenuItem[], schedule?: PublicSchedule } | null>('snapshot', null)
const items = ref<MenuItem[]>(snapshot?.items ?? [])
const schedule = ref<PublicSchedule | undefined>(snapshot?.schedule)
const loading = ref(false)
const failed = ref(false)
let revision = 0
async function load() {
  const id = ++revision
  failed.value = false
  loading.value = true
  try {
    if (route.meta.page === 'dishes') {
      const data = await listPublicMenu()
      if (id === revision) items.value = data.filter(x => x.is_visible).sort((a,b) => (a.display_order ?? 0) - (b.display_order ?? 0))
    } else if (route.meta.page === 'home') {
      const data = await getSchedule()
      if (id === revision) schedule.value = data
    }
  } catch { if (id === revision) failed.value = true }
  finally { if (id === revision) loading.value = false }
}
if (!import.meta.env.SSR) watch(() => route.meta.page, load, { immediate: true })
const englishCategories: Record<Category, string> = {
  'Entrées': 'Starters',
  'Les Fondus': 'Fondues',
  'Les spécialités franco-suisses': 'French and Swiss specialities',
  'Accompagnements': 'Sides',
  'Desserts': 'Desserts',
}
const groups = computed(() => {
  const names = new Map<string | undefined, string>(
    categories.map(category => [category, t(category, englishCategories[category])]),
  )
  for (const item of items.value) {
    if (!item.customSection) continue
    const key = categoryOf(item)
    if (!names.has(key)) names.set(key, item.customSection)
  }
  names.set(undefined, t('Autres propositions', 'Other dishes'))
  return [...names].map(([key, name], index) => ({
    id: 'menu-section-' + index,
    name,
    dishes: items.value.filter(item => categoryOf(item) === key),
  })).filter(group => group.dishes.length)
})
function jumpToGroup(id: string) {
  const heading = document.getElementById(id)
  heading?.focus({ preventScroll: true })
  heading?.scrollIntoView({ block: 'start' })
}
const showMap = ref(false)

const pin = [coordinates.latitude, coordinates.longitude].join(',')
const directions = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(pin)
const mapPlace = encodeURIComponent('La Denrée Savoyarde, ' + restaurantAddress + ', 74140 Yvoire')
const mapKey = import.meta.env.VITE_GOOGLE_MAPS_EMBED_KEY?.trim()
const mapUrl = mapKey
  ? 'https://www.google.com/maps/embed/v1/place?key=' + encodeURIComponent(mapKey) + '&q=' + mapPlace
  : 'https://maps.google.com/maps?q=' + mapPlace + '&z=16&output=embed'
const villagePhoto = import.meta.glob('../assets/yvoire.{jpg,jpeg,webp,png}', { eager: true, import: 'default', query: '?url' })
const villagePhotoUrl = Object.values(villagePhoto)[0] as string | undefined
const week = computed(() => [1, 2, 3, 4, 5, 6, 0].map(index => {
  const label = new Intl.DateTimeFormat(t('fr', 'en'), { weekday: 'long', timeZone: 'UTC' })
    .format(new Date(Date.UTC(2024, 0, 7 + index)))
  const slots = (schedule.value?.weekly_hours ?? []).filter(slot => slot.day_of_week === index)
    .sort((a, b) => a.open_time.localeCompare(b.open_time))
  const intervals: { start: string; end: string }[] = []
  for (const slot of slots) {
    const previous = intervals.at(-1)
    if (previous && slot.open_time <= previous.end) {
      if (slot.close_time > previous.end) previous.end = slot.close_time
    } else {
      intervals.push({ start: slot.open_time, end: slot.close_time })
    }
  }
  return { label, intervals }
}))
function formatDate(date: string) {
  return new Intl.DateTimeFormat(t('fr', 'en'), { dateStyle: 'medium', timeZone: 'UTC' })
    .format(new Date(date + 'T00:00:00Z'))
}
watch(() => route.fullPath, async () => {
  if (route.meta.page !== 'home' || route.hash !== '#visit-title') return
  await nextTick()
  goToVisit()
}, { immediate: true, flush: 'post' })
function goToVisit() {
  const heading = document.getElementById('visit-title')
  heading?.focus({ preventScroll: true })
  heading?.scrollIntoView({ block: 'start' })
}
</script>
<template>
<IonApp><IonPage><IonContent :key="String(route.meta.page)" class="paper">
<header class="site-header" :class="{ 'on-photo': route.meta.page === 'home' }">
  <RouterLink class="brand" :to="pathFor('home')" :aria-label="t('La Denrée Savoyarde, accueil', 'La Denrée Savoyarde, home')">
    <span class="logo" aria-hidden="true"><img :src="logoPhoto" alt="" /></span>
  </RouterLink>
  <div class="header-actions">
    <LanguageButton>FR / EN</LanguageButton>
    <details class="site-menu" :key="String(route.meta.page)">
      <summary :aria-label="t('Ouvrir le menu','Open navigation')"><span v-if="snapshot" aria-hidden="true">☰</span><IonIcon v-else :icon="menuOutline" /></summary>
      <div>
        <RouterLink :to="pathFor('dishes')">{{ t('La carte','Menu') }}</RouterLink>
        <RouterLink :to="{ path: pathFor('home'), hash: '#visit-title' }">{{ t('Nous trouver','Find us') }}</RouterLink>
        <RouterLink :to="pathFor('booking')">{{ t('Réserver une table','Book a table') }}</RouterLink>
      </div>
    </details>
  </div>
</header>
<main :class="{ shell: route.meta.page !== 'home' }">
<template v-if="route.meta.page === 'home'">
  <section class="hero">
    <div class="crop hero-photo" aria-hidden="true"><img :src="heroReference" alt="" fetchpriority="high" /></div>
    <div class="hero-copy">
      <p class="eyebrow">Yvoire · Haute-Savoie</p>
      <h1><span>{{ t('Tous', 'All for') }}</span> <span>{{ t('fondus !', 'fondue!') }}</span></h1>
      <p class="hero-subtitle">{{ t('Fondues, spécialités savoyardes et bons moments à Yvoire.', 'Fondues, Savoyard specialities and good times in Yvoire.') }}</p>
      <div class="actions">
        <RouterLink class="cta" :to="pathFor('booking')"><IonIcon :icon="calendarOutline" />{{ t('Réserver une table','Book a table') }}</RouterLink>
        <RouterLink :to="pathFor('dishes')">{{ t('Voir la carte','View the menu') }} →</RouterLink>
      </div>
    </div>
  </section>
  <div class="wrap">
    <div class="quick-access"><RouterLink :to="{ path: pathFor('home'), hash: '#visit-title' }">{{ t('Accès & horaires','Directions & hours') }} ↓</RouterLink></div>
    <section class="discover">
      <h2>{{ t('Ça fond. Ça gratine.','Melted. Golden.') }}</h2>
      <p class="intro">{{ t('Au cœur d’Yvoire, on se retrouve autour d’un caquelon. À La Denrée Savoyarde, on aime les fondues suisses, les fondues savoyardes et les débats sur qui a perdu son bout de pain.', 'In the heart of Yvoire, we gather around the fondue pot. At La Denrée Savoyarde, we love Swiss fondue, Savoyard fondue and a good debate over who dropped their bread.') }}</p>
      <div class="features">
        <article>
          <span class="crop fondue" aria-hidden="true"><img :src="homeReference" alt="" loading="lazy" /></span>
          <h3>{{ t('Les fondues','Our fondues') }}</h3>
          <p>{{ t('Le plaisir de tremper, de partager, de recommencer.', 'Dip, share and do it all again.') }}</p>
        </article>
        <article>
          <span class="crop cheese" aria-hidden="true"><img :src="homeReference" alt="" loading="lazy" /></span>
          <h3>{{ t('Les spécialités fromage','Cheese specialities') }}</h3>
          <p>{{ t('Le fromage dans toute sa gourmandise.', 'Cheese at its most indulgent.') }}</p>
        </article>
      </div>
      <ul class="drink-bubbles">
        <li><img :src="winePhoto" alt="" loading="lazy" width="800" height="800" /><h3>{{ t('Les vins', 'Wines') }}</h3></li>
        <li><img :src="beerPhoto" alt="" loading="lazy" width="800" height="800" /><h3>{{ t('Les bières locales', 'Local beers') }}</h3></li>
        <li><img :src="teaPhoto" alt="" loading="lazy" width="800" height="800" /><h3>{{ t('Le salon de thé', 'Tea room') }}</h3></li>
      </ul>
      <div class="menu-cta"><RouterLink class="cta" :to="pathFor('dishes')">{{ t('Voir la carte complète','View the full menu') }} →</RouterLink></div>
    </section>
    <section class="season-news" aria-labelledby="season-title">
      <p class="eyebrow">{{ t('En ce moment','Right now') }}</p>
      <h2 id="season-title">{{ t('Les rendez-vous de saison.','Seasonal news.') }}</h2>
      <p>{{ t('On vous accueille', 'Come and see us') }} <strong>{{ t('de février à octobre, puis pendant les vacances de Noël', 'from February to October and during the Christmas holidays') }}</strong>. {{ t('Retrouvez les horaires d’ouverture plus bas.', 'See our opening hours below.') }}</p>
    </section>
  </div>
  <img class="frieze" :src="poyaFrieze" alt="" width="2240" height="150" loading="lazy" />
  <section class="wrap venue" aria-labelledby="visit-title">
    <p class="eyebrow">{{ t('Village médiéval · Yvoire','Medieval village · Yvoire') }}</p>
    <h2 id="visit-title" tabindex="-1">{{ t('On se retrouve à Yvoire ?','Meet us in Yvoire?') }}</h2>
    <div class="venue-village">
      <img v-if="villagePhotoUrl" :src="villagePhotoUrl" :alt="t('Une porte du village médiéval d’Yvoire','A gate of the medieval village of Yvoire')" loading="lazy" />
      <p>{{ t('Sur les rives du Léman, les portes médiévales d’Yvoire ouvrent sur des ruelles de pierre qui descendent vers le port. La Denrée Savoyarde se trouve au cœur du village.', 'On Lake Geneva, Yvoire’s medieval gates open onto stone lanes leading down to the harbour. La Denrée Savoyarde sits in the heart of the village.') }}</p>
    </div>
    <div class="venue-grid">
      <div class="venue-address">
        <address><strong>La Denrée Savoyarde</strong><br />{{ restaurantAddress }}<br />74140 Yvoire</address>
        <a href="tel:+33607691513">06 07 69 15 13</a>
        <a class="cta" :href="directions" target="_blank" rel="noopener"><IonIcon :icon="navigateOutline" />{{ t('Itinéraire','Get directions') }}</a>
      </div>
      <div class="map-panel">
        <iframe v-if="showMap" :src="mapUrl" :title="t('Carte Google Maps du restaurant','Google map of the restaurant')" referrerpolicy="strict-origin-when-cross-origin" loading="lazy" allowfullscreen></iframe>
        <div v-else-if="!snapshot" class="map-facade">
          <IonIcon :icon="locationOutline" />
          <button class="cta" type="button" @click="showMap = true">{{ t('Afficher Google Maps','Load Google Maps') }}</button>
          <p>{{ t('Google traite des données de navigation quand tu actives la carte.', 'Google processes browsing data when you load the map.') }} <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">{{ t('Confidentialité Google','Google privacy') }} ↗</a></p>
        </div>
        <button v-if="showMap" type="button" class="hide-map" @click="showMap = false">{{ t('Masquer la carte','Hide the map') }}</button>
      </div>
    </div>
    <section class="venue-hours" aria-labelledby="hours-title">
      <h3 id="hours-title">{{ t('Horaires d’ouverture','Opening hours') }}</h3>
      <p v-if="loading" role="status">{{ t('Chargement des horaires…','Loading opening hours…') }}</p>
      <p v-else-if="failed" role="alert">{{ t('Horaires indisponibles.','Opening hours unavailable.') }} <button type="button" @click="load">{{ t('Réessayer','Retry') }}</button></p>
      <p v-else-if="!schedule">{{ t('Pour vérifier les horaires, appelez le restaurant.', 'Please call the restaurant to check opening hours.') }}</p>
      <template v-else-if="schedule">
        <p v-if="!schedule.weekly_hours?.length">{{ t('Horaires à venir.','Opening hours coming soon.') }}</p>
        <dl v-else>
          <div v-for="day in week" :key="day.label">
            <dt>{{ day.label }}</dt>
            <dd>{{ day.intervals.map(slot => slot.start + ' – ' + slot.end).join(' · ') || t('Fermé','Closed') }}</dd>
          </div>
        </dl>
        <h4 v-if="schedule.upcoming_closures?.length">{{ t('Fermetures annoncées','Upcoming closures') }}</h4>
        <p v-for="closure in schedule.upcoming_closures" :key="closure.id">{{ formatDate(closure.start_date) }} – {{ formatDate(closure.end_date) }} · {{ closure.reason }}</p>
      </template>
    </section>
  </section>
  <section class="wrap faq">
    <h2>{{ t('Questions fréquentes', 'Frequently asked questions') }}</h2>
    <details v-for="[question, answer] in faq[english ? 'en' : 'fr']" :key="question">
      <summary>{{ question }}</summary><p>{{ answer }}</p>
    </details>
  </section>
</template>
<template v-else><h1>{{ t('La carte','Our menu') }}</h1>
<p>{{ t('Vous êtes plutôt fondue classique ou du genre à regarder d’abord les suggestions ? Commencez par', 'Do you go for a classic fondue or look at the specials first? Start with the') }} <strong>{{ t('Les Fondus', 'Fondues') }}</strong>{{ t(', puis faites un tour du côté des', ', then take a look at the') }} <strong>{{ t('Spécialités franco-suisses', 'French and Swiss specialities') }}</strong>. {{ t('Et si vous avez encore un peu de place, les desserts sont tout en bas.', 'And if you’ve still got room, the desserts are right at the bottom.') }}</p>
<p v-if="loading" role="status">{{ t('Chargement…','Loading…') }}</p>
<p v-else-if="failed" role="alert">{{ t('Chargement impossible.','Unable to load.') }} <button @click="load">{{ t('Réessayer','Retry') }}</button></p>
<template v-else><p v-if="!groups.length">{{ t('Pour connaître la carte du jour, appelez le','For the current menu, call') }} <a href="tel:+33607691513">{{ t('06 07 69 15 13','+33 6 07 69 15 13') }}</a>.</p>
<div v-if="!snapshot && groups.length > 1" class="menu-links" role="group" :aria-label="t('Rubriques de la carte','Menu sections')">
  <button v-for="group in groups" :key="group.id" type="button" @click="jumpToGroup(group.id)">{{ group.name }}</button>
</div>
<section v-for="group in groups" :key="group.id">
  <h2 :id="group.id" tabindex="-1">{{ group.name }}</h2>
  <article v-for="item in group.dishes" :key="item.id">
    <strong>{{ item.title }}</strong>
    <span>{{ new Intl.NumberFormat(t('fr-FR','en-IE'),{style:'currency',currency:'EUR'}).format(item.price_cents/100) }}</span>
    <p v-if="item.description">{{ item.description }}</p>
  </article>
</section></template>
</template></main>
<footer class="wrap footer" v-if="route.meta.page === 'home'">
  <RouterLink class="brand" :to="pathFor('home')"><span class="logo" aria-hidden="true"><img :src="logoPhoto" alt="" /></span>La Denrée Savoyarde</RouterLink>
  <RouterLink :to="pathFor('dishes')">{{ t('La carte','Menu') }}</RouterLink>
  <RouterLink :to="{ path: pathFor('home'), hash: '#visit-title' }">{{ t('Nous trouver','Find us') }}</RouterLink>
</footer>
<nav class="dock" :aria-label="t('Accès rapides','Quick links')">
  <RouterLink :to="pathFor('dishes')"><IonIcon :icon="bookOutline" />{{ t('Carte','Menu') }}</RouterLink>
  <RouterLink :to="{ path: pathFor('home'), hash: '#visit-title' }"><IonIcon :icon="locationOutline" />{{ t('Nous trouver','Find us') }}</RouterLink>
  <RouterLink class="cta" :to="pathFor('booking')"><IonIcon :icon="calendarOutline" />{{ t('Réserver','Book') }}</RouterLink>
</nav>
</IonContent></IonPage></IonApp>
</template>
<style scoped src="../assets/restaurant.css"></style>
