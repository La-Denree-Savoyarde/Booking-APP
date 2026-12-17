<script setup lang="ts">
import { computed, nextTick, ref, toRef } from 'vue'
import { useMinuteClock } from '../../../../packages/shared/useMinuteClock'
import { calendarOutline, navigateOutline } from 'ionicons/icons'
import { offSeasonEnd, seasonEnd, seasonBoundary } from '../../../../packages/shared/season'
import { shiftDay, weekday } from '../../../../packages/shared/dates'
import type { PublicSchedule } from '../../../../packages/shared/api'
import { synced } from '../snapshot'
import { availability, season } from '../availability'
import { timeLabel } from '../bookingLabels'
import { address as restaurantAddress, coordinates, directions, locality, phone } from '../contact'
import { faq } from '../seo'
import { t, english, pathFor } from '../publicLanguage'
import Icon from '../../../../packages/shared/Icon.vue'
import Picture from '../components/Picture.vue'
import { allowMotion } from '../../../../packages/shared/transition'

const props = defineProps<{
  schedule?: PublicSchedule
  updated?: number
  loading: boolean
  failed: boolean
  freshness: string
}>()
const schedule = toRef(props, 'schedule')
defineEmits<{ retry: [] }>()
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
const villagePhoto = import.meta.glob('../assets/yvoire.{jpg,jpeg,webp,png}', {
  eager: true,
  import: 'default',
  query: '?url',
})
const villagePhotoUrl = Object.values(villagePhoto)[0] as string | undefined
const week = computed(() =>
  [1, 2, 3, 4, 5, 6, 0].map((index) => {
    const label = new Intl.DateTimeFormat(t('fr', 'en'), { weekday: 'long', timeZone: 'UTC' }).format(
      new Date(Date.UTC(2024, 0, 7 + index)),
    )
    const slots = (schedule.value?.weekly_hours ?? [])
      .filter((slot) => slot.day_of_week === index)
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
    return { label, intervals, sittings: schedule.value?.services_by_day?.[index] ?? [] }
  }),
)
const { now } = useMinuteClock(props.updated ?? (import.meta.env.SSR ? undefined : synced.home))
const dates = computed(() => availability(schedule.value, now.value))
const dailyHours = computed(() => {
  if (!schedule.value) return ''
  const { opening, first, times, today, closed } = dates.value
  if (closed?.end_date === offSeasonEnd) return t('Fermé pour la saison.', 'Closed for the season.')
  const prefix = closed
    ? t('Fermeture exceptionnelle jusqu’au ', 'Exceptionally closed through ') +
      formatDate(closed.end_date) +
      '. '
    : ''
  // A published sitting does not imply a closing time.
  if (first && (!opening || first < opening)) {
    const day = first === today ? t('Aujourd’hui', 'Today') : formatDate(first)
    return prefix + day + t(' · Prochain service à ', ' · Next sitting at ') + timeLabel(times(first)[0])
  }
  if (!opening) return prefix || season(today)
  const intervals = week.value[weekday(opening)].intervals
  if (opening === today)
    return (
      t('Aujourd’hui', 'Today') +
      ' · ' +
      intervals.map((slot) => timeLabel(slot.start) + ' – ' + timeLabel(slot.end)).join(' · ')
    )
  return (
    (prefix || t('Fermé aujourd’hui · ', 'Closed today · ')) +
    t('Prochaine ouverture le ', 'Next opening ') +
    formatDate(opening) +
    t(' à ', ' at ') +
    timeLabel(intervals[0].start)
  )
})
function formatDate(date: string) {
  return new Intl.DateTimeFormat(t('fr', 'en'), { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(date + 'T00:00:00Z'),
  )
}
</script>
<template>
  <section class="hero">
    <div class="crop hero-photo" aria-hidden="true">
      <Picture name="hero" priority sizes="(max-width: 759px) 850px, 140vw" />
    </div>
    <div class="hero-copy">
      <p class="eyebrow">Yvoire · Haute-Savoie</p>
      <h1>
        <span>{{ t('Tous', 'All for') }}</span> <span>{{ t('fondus !', 'fondue!') }}</span>
      </h1>
      <p class="hero-subtitle">
        {{
          t(
            'Fondues, spécialités savoyardes et bons moments à Yvoire.',
            'Fondues, Savoyard specialities and good times in Yvoire.',
          )
        }}
      </p>
      <div class="actions">
        <RouterLink :view-transition="allowMotion()" class="cta" :to="pathFor('booking')">
          <Icon :icon="calendarOutline" />{{ t('Réserver une table', 'Book a table') }}
        </RouterLink>
      </div>
      <p v-if="dailyHours" class="daily-hours">{{ dailyHours }}</p>
      <p v-if="failed" role="alert">
        {{ t('Actualisation des horaires impossible.', 'Unable to refresh opening hours.') }} {{ freshness }}
      </p>
    </div>
  </section>
  <div class="quick-access">
    <RouterLink :view-transition="allowMotion()" :to="{ path: pathFor('home'), hash: '#visit-title' }"
      >{{ t('Accès & horaires', 'Directions & hours') }} ↓</RouterLink
    >
  </div>
  <div class="wrap">
    <section class="discover">
      <h2>{{ t('Ça fond. Ça gratine.', 'Melted. Golden.') }}</h2>
      <p class="intro">
        {{
          t(
            'Au cœur d’Yvoire, on se retrouve autour d’un caquelon. À La Denrée Savoyarde, on aime les fondues suisses, les fondues savoyardes et les débats sur qui a perdu son bout de pain.',
            'In the heart of Yvoire, we gather around the fondue pot. At La Denrée Savoyarde, we love Swiss fondue, Savoyard fondue and a good debate over who dropped their bread.',
          )
        }}
      </p>
      <div class="features">
        <article>
          <span class="crop fondue" aria-hidden="true"><Picture name="home" sizes="100vw" /></span>
          <h3>{{ t('Les fondues', 'Our fondues') }}</h3>
          <p>
            {{ t('Le plaisir de tremper, de partager, de recommencer.', 'Dip, share and do it all again.') }}
          </p>
        </article>
        <article>
          <span class="crop cheese" aria-hidden="true"><Picture name="home" sizes="100vw" /></span>
          <h3>{{ t('Les spécialités fromage', 'Cheese specialities') }}</h3>
          <p>{{ t('Le fromage dans toute sa gourmandise.', 'Cheese at its most indulgent.') }}</p>
        </article>
      </div>
      <ul class="drink-bubbles">
        <li>
          <Picture name="wine" sizes="(max-width: 540px) 42vw, 280px" />
          <h3>{{ t('Les vins', 'Wines') }}</h3>
        </li>
        <li>
          <Picture name="beer" sizes="(max-width: 540px) 42vw, 280px" />
          <h3>{{ t('Les bières locales', 'Local beers') }}</h3>
        </li>
        <li>
          <Picture name="tea" sizes="(max-width: 540px) 42vw, 280px" />
          <h3>{{ t('Le salon de thé', 'Tea room') }}</h3>
        </li>
      </ul>
      <div class="menu-cta">
        <RouterLink :view-transition="allowMotion()" :to="pathFor('dishes')"
          >{{ t('Voir la carte complète', 'View the full menu') }} →</RouterLink
        >
      </div>
    </section>
    <section class="season-news" aria-labelledby="season-title">
      <p class="eyebrow">{{ t('En ce moment', 'Right now') }}</p>
      <h2 id="season-title">{{ t('Les rendez-vous de saison.', 'Seasonal news.') }}</h2>
      <p>
        {{ t('On vous accueille', 'Come and see us') }}
        <strong>{{
          t(
            'de février à octobre, puis pendant les vacances de Noël',
            'from February to October and during the Christmas holidays',
          )
        }}</strong>. {{ t('Retrouvez les horaires d’ouverture plus bas.', 'See our opening hours below.') }}
      </p>
    </section>
  </div>
  <Picture class="frieze" name="frieze" sizes="100vw" />
  <section class="wrap venue" aria-labelledby="visit-title">
    <p class="eyebrow">{{ t('Village médiéval · Yvoire', 'Medieval village · Yvoire') }}</p>
    <h2 id="visit-title" tabindex="-1">{{ t('On se retrouve à Yvoire ?', 'Meet us in Yvoire?') }}</h2>
    <div class="venue-village">
      <img
        v-if="villagePhotoUrl"
        :src="villagePhotoUrl"
        :alt="t('Une porte du village médiéval d’Yvoire', 'A gate of the medieval village of Yvoire')"
        loading="lazy"
      />
      <p>
        {{
          t(
            'Sur les rives du Léman, les portes médiévales d’Yvoire ouvrent sur des ruelles de pierre qui descendent vers le port. La Denrée Savoyarde se trouve au cœur du village.',
            'On Lake Geneva, Yvoire’s medieval gates open onto stone lanes leading down to the harbour. La Denrée Savoyarde sits in the heart of the village.',
          )
        }}
      </p>
    </div>
    <div class="venue-address">
      <address><strong>La Denrée Savoyarde</strong><br />{{ restaurantAddress }}<br />{{ locality }}</address>
      <a :href="phone.href">{{ english ? phone.international : phone.national }}</a>
      <a class="directions" :href="directions" target="_blank" rel="noopener noreferrer"
        ><Icon :icon="navigateOutline" />{{ t('Itinéraire sur Google Maps', 'Directions on Google Maps') }}</a
      >
    </div>
    <section class="map-panel" aria-labelledby="map-title">
      <h3 id="map-title">{{ t('Carte Google Maps', 'Google Maps') }}</h3>
      <template v-if="mapChoice === 'ask'">
        <p>
          {{
            t(
              'Si vous activez la carte, Google reçoit des données de navigation, dont votre adresse IP, et peut utiliser des cookies pour afficher la carte, mesurer son utilisation et personnaliser ses services.',
              'If you enable the map, Google receives browsing data, including your IP address, and may use cookies to display the map, measure usage and personalise its services.',
            )
          }}
          <a
            :href="
              t('https://policies.google.com/privacy?hl=fr', 'https://policies.google.com/privacy?hl=en')
            "
            target="_blank"
            rel="noopener noreferrer"
            >{{ t('Confidentialité Google', 'Google Privacy Policy') }}</a>.
        </p>
        <div class="map-actions">
          <button ref="mapControl" class="map-choice" type="button" @click="chooseMap('allow')">
            {{ t('Autoriser Google Maps', 'Allow Google Maps') }}
          </button>
          <button class="map-choice" type="button" @click="chooseMap('refuse')">
            {{ t('Refuser', 'Decline') }}
          </button>
        </div>
      </template>
      <template v-else-if="mapChoice === 'allow'">
        <button ref="mapControl" class="map-choice" type="button" @click="chooseMap('refuse')">
          {{ t('Retirer l’accord et masquer la carte', 'Withdraw consent and hide the map') }}
        </button>
        <iframe
          :src="mapURL"
          :title="t('Emplacement de La Denrée Savoyarde', 'Location of La Denrée Savoyarde')"
          referrerpolicy="strict-origin-when-cross-origin"
          loading="lazy"
          allowfullscreen
        ></iframe>
      </template>
      <button v-else ref="mapControl" class="map-choice" type="button" @click="chooseMap('ask')">
        {{ t('Modifier mon choix Google Maps', 'Change my Google Maps choice') }}
      </button>
    </section>
    <section class="venue-hours" aria-labelledby="hours-title">
      <h3 id="hours-title">{{ t('Horaires d’ouverture', 'Opening hours') }}</h3>
      <p v-if="loading && !schedule" role="status">
        {{ t('Chargement des horaires…', 'Loading opening hours…') }}
      </p>
      <p v-else-if="failed" role="alert">
        {{ t('Horaires indisponibles.', 'Opening hours unavailable.') }}
        <button type="button" @click="$emit('retry')">{{ t('Réessayer', 'Retry') }}</button>
      </p>
      <p v-if="!schedule && !loading && !failed">
        {{
          t(
            'Pour vérifier les horaires, appelez le restaurant.',
            'Please call the restaurant to check opening hours.',
          )
        }}
      </p>
      <template v-else-if="schedule">
        <p v-if="seasonEnd(schedule) && schedule.weekly_hours.length">
          {{ t('Horaires de saison jusqu’au ', 'Seasonal hours through ')
          }}{{ formatDate(shiftDay(seasonEnd(schedule)!.start_date, -1)) }}
        </p>
        <p v-if="!schedule.weekly_hours?.length">{{ dailyHours }}</p>
        <dl v-else>
          <div v-for="day in week" :key="day.label">
            <dt>{{ day.label }}</dt>
            <dd>
              {{
                day.intervals.map((slot) => slot.start + ' – ' + slot.end).join(' · ') ||
                day.sittings.join(' · ') ||
                t('Fermé', 'Closed')
              }}
            </dd>
          </div>
        </dl>
        <h4 v-if="schedule.upcoming_closures?.length">
          {{ t('Fermetures annoncées', 'Upcoming closures') }}
        </h4>
        <p v-for="closure in schedule.upcoming_closures" :key="closure.id">
          {{
            closure.end_date === offSeasonEnd
              ? t('Fin de saison le ', 'Closed from ') + formatDate(closure.start_date)
              : formatDate(closure.start_date) +
                ' – ' +
                formatDate(closure.end_date) +
                ' · ' +
                (seasonBoundary(closure, seasonEnd(schedule))
                  ? t('Avant ouverture de saison', 'Before the season')
                  : closure.reason)
          }}
        </p>
      </template>
    </section>
  </section>
  <section id="faq" class="wrap faq">
    <h2>{{ t('Questions fréquentes', 'Frequently asked questions') }}</h2>
    <details v-for="[question, answer] in faq[english ? 'en' : 'fr']" :key="question">
      <summary>{{ question }}</summary>
      <p>{{ answer }}</p>
    </details>
    <RouterLink class="faq-more" :to="pathFor('faq')"
      >{{ t('Voir toutes les questions', 'See all questions') }} →</RouterLink
    >
  </section>
</template>
