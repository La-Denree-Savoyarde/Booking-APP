<script setup lang="ts">
import { inject, computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { allowMotion } from '../../../../packages/shared/transition'
import { vFlyout } from '../../../../packages/shared/flyout'
import { offSeasonEnd, seasonEnd, seasonBoundary } from '../../../../packages/shared/season'
import { shiftDay, weekday } from '../../../../packages/shared/dates'
import { useRoute } from 'vue-router'
import { bookOutline, calendarOutline, locationOutline, menuOutline, navigateOutline } from 'ionicons/icons'
import Icon from '../../../../packages/shared/Icon.vue'
import Picture from '../components/Picture.vue'
import pictures from '../pictures.json'
import { menu, hours, synced, type Snapshot } from '../snapshot'
import { availability, season } from '../availability'
import { address as restaurantAddress, coordinates, directions, locality, phone } from '../contact'
import { getSchedule } from '../../../../packages/shared/api'
import { listPublicMenu, publishedPhoto, type MenuItem } from '../../../../packages/shared/menuApi'
import { categories, categoryOf, type Category } from '../../../../packages/shared/menuOrder'
import LanguageButton from '../components/LanguageButton.vue'
import SiteLegalLinks from '../components/SiteLegalLinks.vue'
import { faq, faqSections } from '../seo'
import { t, english, pathFor } from '../publicLanguage'
const route = useRoute()
const snapshot = inject<Snapshot | null>('snapshot', null)
const items = snapshot ? ref(snapshot.items ?? []) : menu
const schedule = snapshot ? ref(snapshot.schedule) : hours
const freshness = computed(() => {
  if (!failed.value) return ''
  const updated = synced[route.meta.page === 'dishes' ? 'dishes' : 'home']
  return updated ? t('Dernière mise à jour le ', 'Last updated ') +
    new Date(updated).toLocaleString(t('fr-FR','en-GB'), { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle:'short' }) : ''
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
      if (id === revision) items.value = data.filter(x => x.is_visible).sort((a,b) => (a.display_order ?? 0) - (b.display_order ?? 0))
    } else if (route.meta.page === 'home') {
      const data = await getSchedule(controller.signal)
      if (id === revision) { schedule.value = data; synced.home = Date.now() }
    }
  } catch { if (id === revision) failed.value = true }
  finally { if (id === revision) loading.value = false }
}
watch(() => route.meta.page, load)
const currency = computed(() => new Intl.NumberFormat(t('fr-FR','en-IE'), { style:'currency', currency:'EUR' }))
const englishCategories: Record<Category, string> = {
  'Entrées': 'Starters',
  'Les fondues': 'Fondues',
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
function focusAndScroll(id: string) {
  const target = document.getElementById(id)
  target?.focus({ preventScroll: true })
  target?.scrollIntoView({ block: 'start' })
}
const menuNav = ref<HTMLElement>()
const activeGroup = ref('')
let sections: IntersectionObserver | undefined
watch([groups, menuNav], ([list, nav]) => {
  sections?.disconnect()
  activeGroup.value = list[0]?.id ?? ''
  if (!nav || !('IntersectionObserver' in window)) return
  const visible = new Set<string>()
  sections = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const id = entry.target.querySelector('h2')!.id
      if (entry.isIntersecting) visible.add(id)
      else visible.delete(id)
    }
    activeGroup.value = list.find(group => visible.has(group.id))?.id ?? activeGroup.value
  }, { rootMargin: '-90px 0px -25% 0px' })
  document.querySelectorAll('.menu-section').forEach(section => sections!.observe(section))
}, { immediate: true, flush: 'post' })
watch(activeGroup, id => {
  const nav = menuNav.value
  const button = nav?.querySelector<HTMLButtonElement>(`[aria-controls="${id}"]`)
  if (nav && button) nav.scrollLeft = button.offsetLeft - (nav.clientWidth - button.offsetWidth) / 2
}, { flush: 'post' })
const pin = [coordinates.latitude, coordinates.longitude].join(',')
const mapKey = import.meta.env.VITE_GOOGLE_MAPS_EMBED_KEY?.trim()
const mapURL = mapKey
  ? 'https://www.google.com/maps/embed/v1/place?' + new URLSearchParams({ key: mapKey, q: pin })
  : 'https://maps.google.com/maps?' + new URLSearchParams({ q: pin, z: '16', output: 'embed' })
const mapChoice = ref<'ask' | 'allow' | 'refuse'>('ask')
const mapControl = ref<HTMLButtonElement>()
async function chooseMap(choice: typeof mapChoice.value) {
  mapChoice.value = choice
  await nextTick()
  mapControl.value?.focus()
}
watch(() => route.meta.page, () => { mapChoice.value = 'ask' })
const villagePhoto = import.meta.glob('../assets/yvoire.{jpg,jpeg,webp,png}', { eager: true, import: 'default', query: '?url' })
const villagePhotoUrl = Object.values(villagePhoto)[0] as string | undefined
const lightbox = ref<HTMLDialogElement>()
const enlarged = ref<MenuItem>()
const missing = ref(new Set<string>())
function hasPicture(item: MenuItem) {
  return !missing.value.has(item.id) && (Object.hasOwn(pictures, 'dish-' + item.id) || publishedPhoto(item))
}
async function enlarge(item: MenuItem) {
  enlarged.value = item
  await nextTick()
  lightbox.value?.showModal()
}
watch(items, () => {
  missing.value.clear()
  if (lightbox.value?.open) lightbox.value.close()
})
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
const now = ref(new Date(snapshot?.updated ?? (import.meta.env.SSR ? Date.now() : synced.home ?? Date.now())))
let clock: number
function updateDay() {
  window.clearInterval(clock)
  if (document.hidden) return
  now.value = new Date()
  clock = window.setInterval(() => { now.value = new Date() }, 60000)
}
onMounted(() => {
  updateDay()
  void load()
  document.addEventListener('visibilitychange', updateDay)
  window.addEventListener('online', load)
})
onUnmounted(() => {
  revision++
  controller?.abort()
  sections?.disconnect()
  window.clearInterval(clock)
  document.removeEventListener('visibilitychange', updateDay)
  window.removeEventListener('online', load)
})
const dates = computed(() => availability(schedule.value, now.value))
const dailyHours = computed(() => {
  if (!schedule.value) return ''
  const { opening, today, closed } = dates.value
  if (closed?.end_date === offSeasonEnd) return t('Fermé pour la saison.', 'Closed for the season.')
  const prefix = closed ? t('Fermeture exceptionnelle jusqu’au ', 'Exceptionally closed through ') + formatDate(closed.end_date) + '. ' : ''
  if (!opening) return prefix || season(today)
  const intervals = week.value[weekday(opening)].intervals
  const hour = (s: string) => english.value ? s : s.replace(/:00$/, ' h').replace(':', ' h ')
  if (opening === today) return t('Aujourd’hui', 'Today') + ' · ' +
    intervals.map(slot => hour(slot.start) + ' – ' + hour(slot.end)).join(' · ')
  return (prefix || t('Fermé aujourd’hui · ', 'Closed today · ')) +
    t('Prochaine ouverture le ', 'Next opening ') + formatDate(opening) + t(' à ', ' at ') + hour(intervals[0].start)
})
function formatDate(date: string) {
  return new Intl.DateTimeFormat(t('fr', 'en'), { dateStyle: 'medium', timeZone: 'UTC' })
    .format(new Date(date + 'T00:00:00Z'))
}
watch(() => route.fullPath, async () => {
  if (route.meta.page !== 'home' || route.hash !== '#visit-title') return
  await nextTick()
  focusAndScroll('visit-title')
}, { immediate: true, flush: 'post' })
</script>
<template>
<div class="paper" :key="String(route.meta.page)">
<a class="skip-link" href="#restaurant-content" @click.prevent="focusAndScroll('restaurant-content')">{{ t('Aller au contenu', 'Skip to content') }}</a>
<header class="site-header" :class="{ 'on-photo': route.meta.page === 'home' }">
  <RouterLink :view-transition="allowMotion()" class="brand" :to="pathFor('home')" :aria-label="t('La Denrée Savoyarde, accueil', 'La Denrée Savoyarde, home')">
    <span class="logo" aria-hidden="true"><Picture name="logo" sizes="200px" /></span>
  </RouterLink>
  <div class="header-actions">
    <LanguageButton />
    <details v-flyout class="site-menu" :key="String(route.meta.page)">
      <summary :aria-label="t('Ouvrir le menu','Open navigation')"><Icon :icon="menuOutline" /></summary>
      <div>
        <RouterLink :view-transition="allowMotion()" :to="pathFor('dishes')">{{ t('La carte','Menu') }}</RouterLink>
        <RouterLink :view-transition="allowMotion()" :to="pathFor('faq')">{{ t('Questions fréquentes','FAQ') }}</RouterLink>
        <RouterLink :view-transition="allowMotion()" :to="{ path: pathFor('home'), hash: '#visit-title' }">{{ t('Nous trouver','Find us') }}</RouterLink>
        <RouterLink :view-transition="allowMotion()" :to="pathFor('booking')">{{ t('Réserver une table','Book a table') }}</RouterLink>
      </div>
    </details>
  </div>
</header>
<main id="restaurant-content" tabindex="-1" :class="{ shell: route.meta.page !== 'home' }">
<template v-if="route.meta.page === 'home'">
  <section class="hero">
    <div class="crop hero-photo" aria-hidden="true"><Picture name="hero" priority sizes="(max-width: 759px) 850px, 140vw" /></div>
    <div class="hero-copy">
      <p class="eyebrow">Yvoire · Haute-Savoie</p>
      <h1><span>{{ t('Tous', 'All for') }}</span> <span>{{ t('fondus !', 'fondue!') }}</span></h1>
      <p class="hero-subtitle">{{ t('Fondues, spécialités savoyardes et bons moments à Yvoire.', 'Fondues, Savoyard specialities and good times in Yvoire.') }}</p>
      <div class="actions">
        <RouterLink :view-transition="allowMotion()" class="cta" :to="pathFor('booking')">
          <Icon :icon="calendarOutline" />{{ t('Réserver une table','Book a table') }}
        </RouterLink>
      </div>
      <p v-if="dailyHours" class="daily-hours">{{ dailyHours }}</p>
      <p v-if="failed" role="alert">{{ t('Actualisation des horaires impossible.', 'Unable to refresh opening hours.') }} {{ freshness }}</p>
    </div>
  </section>
  <div class="wrap">
    <div class="quick-access"><RouterLink :view-transition="allowMotion()" :to="{ path: pathFor('home'), hash: '#visit-title' }">{{ t('Accès & horaires','Directions & hours') }} ↓</RouterLink></div>
    <section class="discover">
      <h2>{{ t('Ça fond. Ça gratine.','Melted. Golden.') }}</h2>
      <p class="intro">{{ t('Au cœur d’Yvoire, on se retrouve autour d’un caquelon. À La Denrée Savoyarde, on aime les fondues suisses, les fondues savoyardes et les débats sur qui a perdu son bout de pain.', 'In the heart of Yvoire, we gather around the fondue pot. At La Denrée Savoyarde, we love Swiss fondue, Savoyard fondue and a good debate over who dropped their bread.') }}</p>
      <div class="features">
        <article>
          <span class="crop fondue" aria-hidden="true"><Picture name="home" sizes="100vw" /></span>
          <h3>{{ t('Les fondues','Our fondues') }}</h3>
          <p>{{ t('Le plaisir de tremper, de partager, de recommencer.', 'Dip, share and do it all again.') }}</p>
        </article>
        <article>
          <span class="crop cheese" aria-hidden="true"><Picture name="home" sizes="100vw" /></span>
          <h3>{{ t('Les spécialités fromage','Cheese specialities') }}</h3>
          <p>{{ t('Le fromage dans toute sa gourmandise.', 'Cheese at its most indulgent.') }}</p>
        </article>
      </div>
      <ul class="drink-bubbles">
        <li><Picture name="wine" sizes="(max-width: 540px) 42vw, 280px" /><h3>{{ t('Les vins', 'Wines') }}</h3></li>
        <li><Picture name="beer" sizes="(max-width: 540px) 42vw, 280px" /><h3>{{ t('Les bières locales', 'Local beers') }}</h3></li>
        <li><Picture name="tea" sizes="(max-width: 540px) 42vw, 280px" /><h3>{{ t('Le salon de thé', 'Tea room') }}</h3></li>
      </ul>
      <div class="menu-cta"><RouterLink :view-transition="allowMotion()" :to="pathFor('dishes')">{{ t('Voir la carte complète','View the full menu') }} →</RouterLink></div>
    </section>
    <section class="season-news" aria-labelledby="season-title">
      <p class="eyebrow">{{ t('En ce moment','Right now') }}</p>
      <h2 id="season-title">{{ t('Les rendez-vous de saison.','Seasonal news.') }}</h2>
      <p>{{ t('On vous accueille', 'Come and see us') }} <strong>{{ t('de février à octobre, puis pendant les vacances de Noël', 'from February to October and during the Christmas holidays') }}</strong>. {{ t('Retrouvez les horaires d’ouverture plus bas.', 'See our opening hours below.') }}</p>
    </section>
  </div>
  <Picture class="frieze" name="frieze" sizes="100vw" />
  <section class="wrap venue" aria-labelledby="visit-title">
    <p class="eyebrow">{{ t('Village médiéval · Yvoire','Medieval village · Yvoire') }}</p>
    <h2 id="visit-title" tabindex="-1">{{ t('On se retrouve à Yvoire ?','Meet us in Yvoire?') }}</h2>
    <div class="venue-village">
      <img v-if="villagePhotoUrl" :src="villagePhotoUrl" :alt="t('Une porte du village médiéval d’Yvoire','A gate of the medieval village of Yvoire')" loading="lazy" />
      <p>{{ t('Sur les rives du Léman, les portes médiévales d’Yvoire ouvrent sur des ruelles de pierre qui descendent vers le port. La Denrée Savoyarde se trouve au cœur du village.', 'On Lake Geneva, Yvoire’s medieval gates open onto stone lanes leading down to the harbour. La Denrée Savoyarde sits in the heart of the village.') }}</p>
    </div>
    <div class="venue-address">
      <address><strong>La Denrée Savoyarde</strong><br />{{ restaurantAddress }}<br />{{ locality }}</address>
      <a :href="phone.href">{{ english ? phone.international : phone.national }}</a>
      <a class="directions" :href="directions" target="_blank" rel="noopener noreferrer"><Icon :icon="navigateOutline" />{{ t('Itinéraire sur Google Maps','Directions on Google Maps') }}</a>
    </div>
    <section class="map-panel" aria-labelledby="map-title">
      <h3 id="map-title">{{ t('Carte Google Maps', 'Google Maps') }}</h3>
      <template v-if="mapChoice === 'ask'">
        <p>{{ t('Si vous activez la carte, Google reçoit des données de navigation, dont votre adresse IP, et peut utiliser des cookies pour afficher la carte, mesurer son utilisation et personnaliser ses services.', 'If you enable the map, Google receives browsing data, including your IP address, and may use cookies to display the map, measure usage and personalise its services.') }}
          <a :href="t('https://policies.google.com/privacy?hl=fr', 'https://policies.google.com/privacy?hl=en')" target="_blank" rel="noopener noreferrer">{{ t('Confidentialité Google', 'Google Privacy Policy') }}</a>.
        </p>
        <div class="map-actions">
          <button ref="mapControl" class="map-choice" type="button" @click="chooseMap('allow')">{{ t('Autoriser Google Maps', 'Allow Google Maps') }}</button>
          <button class="map-choice" type="button" @click="chooseMap('refuse')">{{ t('Refuser', 'Decline') }}</button>
        </div>
      </template>
      <template v-else-if="mapChoice === 'allow'">
        <button ref="mapControl" class="map-choice" type="button" @click="chooseMap('refuse')">{{ t('Retirer l’accord et masquer la carte', 'Withdraw consent and hide the map') }}</button>
        <iframe :src="mapURL" :title="t('Emplacement de La Denrée Savoyarde', 'Location of La Denrée Savoyarde')" referrerpolicy="strict-origin-when-cross-origin" loading="lazy" allowfullscreen></iframe>
      </template>
      <button v-else ref="mapControl" class="map-choice" type="button" @click="chooseMap('ask')">{{ t('Modifier mon choix Google Maps', 'Change my Google Maps choice') }}</button>
    </section>
    <section class="venue-hours" aria-labelledby="hours-title">
      <h3 id="hours-title">{{ t('Horaires d’ouverture','Opening hours') }}</h3>
      <p v-if="loading && !schedule" role="status">{{ t('Chargement des horaires…','Loading opening hours…') }}</p>
      <p v-else-if="failed" role="alert">{{ t('Horaires indisponibles.','Opening hours unavailable.') }} <button type="button" @click="load">{{ t('Réessayer','Retry') }}</button></p>
      <p v-if="!schedule && !loading && !failed">{{ t('Pour vérifier les horaires, appelez le restaurant.', 'Please call the restaurant to check opening hours.') }}</p>
      <template v-else-if="schedule">
        <p v-if="seasonEnd(schedule) && schedule.weekly_hours.length">{{ t('Horaires de saison jusqu’au ', 'Seasonal hours through ') }}{{ formatDate(shiftDay(seasonEnd(schedule)!.start_date,-1)) }}</p>
        <p v-if="!schedule.weekly_hours?.length">{{ dailyHours }}</p>
        <dl v-else>
          <div v-for="day in week" :key="day.label">
            <dt>{{ day.label }}</dt>
            <dd>{{ day.intervals.map(slot => slot.start + ' – ' + slot.end).join(' · ') || t('Fermé','Closed') }}</dd>
          </div>
        </dl>
        <h4 v-if="schedule.upcoming_closures?.length">{{ t('Fermetures annoncées','Upcoming closures') }}</h4>
        <p v-for="closure in schedule.upcoming_closures" :key="closure.id">{{ closure.end_date === offSeasonEnd ? t('Fin de saison le ', 'Closed from ') + formatDate(closure.start_date) : formatDate(closure.start_date)+' – '+formatDate(closure.end_date)+' · '+(seasonBoundary(closure,seasonEnd(schedule)) ? t('Avant ouverture de saison','Before the season') : closure.reason) }}</p>
      </template>
    </section>
  </section>
  <section id="faq" class="wrap faq">
    <h2>{{ t('Questions fréquentes', 'Frequently asked questions') }}</h2>
    <details v-for="[question, answer] in faq[english ? 'en' : 'fr']" :key="question">
      <summary>{{ question }}</summary><p>{{ answer }}</p>
    </details>
    <RouterLink class="faq-more" :to="pathFor('faq')">{{ t('Voir toutes les questions', 'See all questions') }} →</RouterLink>
  </section>
</template>
<div v-else-if="route.meta.page === 'faq'" id="faq" class="faq faq-page">
  <p class="eyebrow">La Denrée Savoyarde · Yvoire</p>
  <h1>{{ t('Questions fréquentes', 'Frequently asked questions') }}</h1>
  <section v-for="group in faqSections[english ? 'en' : 'fr']" :key="group.title">
    <h2>{{ group.title }}</h2>
    <details v-for="[question, answer, ferryLink] in group.items" :key="question">
      <summary>{{ question }}</summary>
      <p>{{ answer }}</p>
      <a v-if="ferryLink" class="faq-more" href="https://www.cgn.ch/fr/horaires-billets">{{ ferryLink }}</a>
    </details>
  </section>
  <div class="actions">
    <RouterLink class="cta" :to="pathFor('booking')">{{ t('Réserver une table', 'Book a table') }}</RouterLink>
    <a :href="phone.href">{{ english ? phone.international : phone.national }}</a>
  </div>
</div>
<template v-else><div class="menu-heading">
  <div><h1>{{ t('La carte','Our menu') }}</h1>
  </div>
  <div class="crop menu-photo" aria-hidden="true"><Picture name="hero" priority sizes="(max-width: 759px) 850px, 140vw" /></div>
</div>
<p>{{ t('Une question sur les allergènes ? Appelez-nous au', 'Questions about allergens? Call us at') }} <a :href="phone.href">{{ phone.international }}</a>.</p>
<p v-if="loading && !items.length" role="status">{{ t('Chargement…','Loading…') }}</p>
<p v-else-if="failed" role="alert">{{ t('Actualisation impossible.','Refresh failed.') }} {{ freshness }} <button @click="load">{{ t('Réessayer','Retry') }}</button></p>
<template v-if="groups.length || !loading"><p v-if="!groups.length">{{ t('Pour connaître la carte du jour, appelez le','For the current menu, call') }} <a :href="phone.href">{{ english ? phone.international : phone.national }}</a>.</p>
<div v-if="groups.length > 1" ref="menuNav" class="menu-links" role="group" :aria-label="t('Rubriques de la carte','Menu sections')">
  <a v-for="group in groups" :key="group.id" :href="'#' + group.id" :aria-controls="group.id"
    :aria-current="group.id === activeGroup ? 'location' : undefined" @click.prevent="activeGroup = group.id; focusAndScroll(group.id)">{{ group.name }}</a>
</div>
<section v-for="group in groups" :key="group.id" class="menu-section">
  <h2 :id="group.id" tabindex="-1">{{ group.name }}</h2>
  <article v-for="item in group.dishes" :key="item.id">
    <strong>{{ item.title }}</strong>
    <span>{{ currency.format(item.price_cents/100) }}</span>
    <p v-if="item.description">{{ item.description }}</p>
    <button v-if="hasPicture(item)" class="dish-photo" type="button" @click="enlarge(item)"
      :aria-label="t('Agrandir la photo de ', 'Enlarge photo of ') + item.title">
      <img v-if="publishedPhoto(item)" :src="publishedPhoto(item)" loading="lazy" alt="" @error="missing.add(item.id)" />
      <Picture v-else :name="'dish-' + item.id" sizes="(max-width: 660px) 80px, 180px" />
    </button>
  </article>
</section>
<dialog ref="lightbox" class="lightbox" aria-labelledby="dish-label" @close="enlarged = undefined" @click.self="lightbox?.close()">
  <template v-if="enlarged">
    <button autofocus @click="lightbox?.close()">{{ t('Fermer','Close') }} ×</button>
    <img v-if="publishedPhoto(enlarged)" :src="publishedPhoto(enlarged)" :alt="enlarged.title" />
    <Picture v-else :name="'dish-' + enlarged.id" sizes="90vw" :alt="enlarged.title" />
    <strong id="dish-label">{{ enlarged.title }}</strong>
  </template>
</dialog>
</template>
</template></main>
<footer class="wrap footer">
  <RouterLink :view-transition="allowMotion()" class="brand" :to="pathFor('home')"><span class="logo" aria-hidden="true"><Picture name="logo" sizes="200px" /></span>La Denrée Savoyarde</RouterLink>
  <RouterLink :view-transition="allowMotion()" :to="pathFor('dishes')">{{ t('La carte','Menu') }}</RouterLink>
  <RouterLink :to="pathFor('faq')">{{ t('Questions fréquentes', 'FAQ') }}</RouterLink>
  <RouterLink :view-transition="allowMotion()" :to="{ path: pathFor('home'), hash: '#visit-title' }">{{ t('Nous trouver','Find us') }}</RouterLink>
  <SiteLegalLinks />
</footer>
<nav class="dock" :aria-label="t('Accès rapides','Quick links')">
  <RouterLink :view-transition="allowMotion()" :to="pathFor('dishes')"><Icon :icon="bookOutline" />{{ t('Carte','Menu') }}</RouterLink>
  <RouterLink :view-transition="allowMotion()" :to="{ path: pathFor('home'), hash: '#visit-title' }"><Icon :icon="locationOutline" />{{ t('Nous trouver','Find us') }}</RouterLink>
  <RouterLink :view-transition="allowMotion()" class="cta" :to="pathFor('booking')"><Icon :icon="calendarOutline" />{{ t('Réserver','Book') }}</RouterLink>
</nav>
</div>
</template>
<style scoped src="../assets/restaurant.css"></style>
