<script setup lang="ts">
import { computed } from 'vue'
import type { PublicSchedule } from '../bookingApi'
import { dayStatusLabels, scheduleForDate, type ScheduleDraft } from '../schedule'

const props = defineProps<{ drafts: readonly ScheduleDraft[]; schedule?: PublicSchedule }>()
const day = defineModel<string>({ required: true })
const monthFormat = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeZone: 'UTC' })
const labels = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const month = computed(() => new Date(day.value.slice(0, 7) + '-01T00:00:00Z'))
const monthKey = computed(() => day.value.slice(0, 7))
const firstCell = computed(() => (month.value.getUTCDay() + 6) % 7)
const closuresOn = (date: string) => props.schedule?.upcoming_closures.filter(c => c.start_date <= date && date <= c.end_date) ?? []
const selected = computed(() => scheduleForDate(day.value, props.drafts, props.schedule))

function daysInMonth(date: Date) {
  const end = new Date(date)
  end.setUTCMonth(end.getUTCMonth() + 1, 0)
  return end.getUTCDate()
}

const days = computed(() => Array.from({ length: daysInMonth(month.value) }, (_, index) => {
  const number = index + 1
  const date = monthKey.value + '-' + String(number).padStart(2, '0')
  const { state } = scheduleForDate(date, props.drafts, props.schedule)
  return { date, number, state, closure: closuresOn(date).length > 0 }
}))

function moveMonth(offset: number) {
  const target = new Date(month.value)
  target.setUTCMonth(target.getUTCMonth() + offset)
  target.setUTCDate(Math.min(Number(day.value.slice(8)), daysInMonth(target)))
  day.value = target.toISOString().slice(0, 10)
}
</script>

<template>
  <div class="month-header">
    <button type="button" aria-label="Mois précédent" :disabled="monthKey === '0001-01'" @click="moveMonth(-1)">‹</button>
    <h2 id="month-title" aria-live="polite">{{ monthFormat.format(month) }}</h2>
    <button type="button" aria-label="Mois suivant" :disabled="monthKey === '9999-12'" @click="moveMonth(1)">›</button>
  </div>
  <div class="month-grid" role="group" aria-label="Jours du mois">
    <span v-for="label in labels" :key="label" class="weekday" aria-hidden="true">{{ label }}</span>
    <span v-for="placeholder in firstCell" :key="'empty-' + placeholder" aria-hidden="true"></span>
    <button v-for="entry in days" :key="entry.date" class="day" type="button"
      :aria-pressed="entry.date === day"
      :aria-label="dateFormat.format(new Date(entry.date)) + ', ' + dayStatusLabels[entry.state] + (entry.closure ? ', fermeture exceptionnelle publiée' : '')"
      @click="day = entry.date">
      <span :class="['circle', entry.state, { exception: entry.closure }]">{{ entry.number }}</span>
    </button>
  </div>
  <ul class="legend" aria-label="Légende du calendrier">
    <li v-for="state in ['open', 'closed', 'annual'] as const" :key="state">
      <span :class="['dot', state]" aria-hidden="true"></span>{{ dayStatusLabels[state] }}
    </li>
    <li><span class="dot exception" aria-hidden="true"></span>Fermeture exceptionnelle publiée</li>
  </ul>
  <div class="selected" role="status">
    <span v-for="closure in closuresOn(day)" :key="closure.id" class="reason">Fermeture exceptionnelle publiée {{ closure.reason }}</span>
    <strong>{{ dateFormat.format(new Date(day)) }}</strong>
    <span>{{ dayStatusLabels[selected.state] }}</span>
    <span v-if="selected.intervals.length">{{ selected.intervals.map(slot => slot.from + ' – ' + slot.to).join(' · ') }}</span>
  </div>
</template>

<style scoped>
.month-header { display: grid; grid-template-columns: 44px 1fr 44px; align-items: center; gap: .5rem; margin-bottom: .85rem; text-align: center; }
h2 { margin: 0; font-size: 1.15rem; font-weight: 700; text-transform: capitalize; }
button { font: inherit; color: inherit; cursor: pointer; }
.month-header button { height: 44px; border: 1px solid #d1dfdb; border-radius: .7rem; background: white; font-size: 1.55rem; line-height: 1; }
button:disabled { opacity: .4; cursor: default; }
.month-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: .16rem .2rem; text-align: center; }
.weekday { font-size: .78rem; color: #526768; font-weight: 600; padding-block: .3rem; }
.day { display: grid; place-items: center; height: 44px; min-width: 0; padding: 0; border: 0; border-radius: .55rem; background: transparent; }
.circle { display: grid; place-items: center; border: 1px solid transparent; border-radius: 50%; width: min(100%, 2.2rem); aspect-ratio: 1; font-size: .88rem; font-weight: 650; }
.day[aria-pressed="true"] .circle { border-color: #183e39; outline: 2px solid #183e39; outline-offset: 1px; }
.day:hover .circle { border-color: #183e39; }
.open { background: #d3efe1; color: #14523d; }
.closed, .pause { background: #ffedce; color: #69450d; }
.annual { background: #f9dce0; color: #802633; }
.empty, .overlap { background: #edf1f1; color: #415558; }
.legend { display: flex; flex-wrap: wrap; gap: .5rem .9rem; list-style: none; margin: .85rem 0; padding: 0; font-size: .78rem; }
.legend li { display: flex; align-items: center; gap: .3rem; }
.dot { width: .72rem; height: .72rem; border: 1px solid currentColor; border-radius: 50%; }
.selected { display: flex; flex-wrap: wrap; align-items: baseline; gap: .35rem .65rem; border-top: 1px solid #e1e9e7; padding-top: .75rem; font-size: .87rem; }
.exception { box-shadow: inset 0 0 0 2px #a63f24; }
.reason { width: 100%; color: #8a321e; overflow-wrap: anywhere; }
.selected strong::first-letter { text-transform: uppercase; }
:focus-visible { outline: 2px solid #81531b; outline-offset: 2px; }
</style>
