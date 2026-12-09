<script setup lang="ts">
import { computed, ref } from 'vue'
import { dayStatusLabels, scheduleForDate, type ScheduleDraft } from '../schedule'
import type { PublicSchedule } from '../bookingApi'

const props = defineProps<{
  drafts: readonly ScheduleDraft[]
  schedule?: PublicSchedule
  counts?: Readonly<Record<string, number>>
}>()
const day = defineModel<string>({ required: true })
const dateInput = ref<HTMLInputElement>()
const minDate = '0001-01-01'
const maxDate = '9999-12-31'
const dayFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeZone: 'UTC' })
const weekDayFormat = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', timeZone: 'UTC' })
const rangeFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

function shift(value: string, offset: number) {
  const date = new Date(value)
  date.setUTCDate(date.getUTCDate() + offset)
  return date
}

const week = computed(() => {
  const offset = -((new Date(day.value).getUTCDay() + 6) % 7)
  return Array.from({ length: 7 }, (_, index) => {
    const date = shift(day.value, offset + index)
    const key = date.toISOString().split('T')[0]
    const inRange = date.getUTCFullYear() >= 1 && date.getUTCFullYear() <= 9999
    const state = inRange ? scheduleForDate(key, props.drafts, props.schedule).state : 'empty'
    return { date, key, state, inRange, count: props.counts?.[key] ?? 0 }
  })
})
const range = computed(() => rangeFormat.formatRange(week.value[0].date, week.value[6].date))
const selectedStatus = computed(() => dayStatusLabels[scheduleForDate(day.value, props.drafts, props.schedule).state])

function changeWeek(offset: number) {
  const next = shift(day.value, offset)
  if (next.getUTCFullYear() < 1) day.value = minDate
  else if (next.getUTCFullYear() > 9999) day.value = maxDate
  else day.value = next.toISOString().split('T')[0]
}

function chooseDate() {
  const input = dateInput.value
  if (!input) return
  if (input.value && input.validity.valid) day.value = input.value
  else input.value = day.value
}
</script>

<template>
  <div class="week-calendar">
    <div class="week-header">
      <button type="button" aria-label="Semaine précédente" :disabled="day === minDate" @click="changeWeek(-7)">‹</button>
      <strong>{{ range }}</strong>
      <button type="button" aria-label="Semaine suivante" :disabled="day === maxDate" @click="changeWeek(7)">›</button>
    </div>
    <div class="week-grid" role="group" aria-label="Jours de la semaine">
      <button
        v-for="entry in week" :key="entry.key" class="day-tile" :class="entry.state"
        type="button" :aria-pressed="entry.key === day" :disabled="!entry.inRange"
        :aria-label="dayFormat.format(entry.date) + ', ' + dayStatusLabels[entry.state] + (counts ? ', ' + entry.count + ' réservations' : '')"
        @click="day = entry.key"
      >
        <span>{{ weekDayFormat.format(entry.date) }}</span>
        <b>{{ entry.date.getUTCDate() }}</b>
        <small v-if="counts">{{ entry.count }}</small>
      </button>
    </div>
    <ul class="legend" aria-label="Légende du calendrier">
      <li v-for="status in ['open', 'closed', 'annual', 'empty'] as const" :key="status">
        <span class="swatch" :class="status" aria-hidden="true"></span>{{ status === 'closed' ? 'Fermé ou en pause' : dayStatusLabels[status] }}
      </li>
    </ul>
    <div class="selected">
      <p role="status"><strong>{{ dayFormat.format(new Date(day)) }}</strong> · {{ selectedStatus }}</p>
      <label>Aller à une date <input ref="dateInput" type="date" :value="day" :min="minDate" :max="maxDate" @change="chooseDate" /></label>
    </div>
  </div>
</template>

<style scoped>
.week-calendar { min-width: 0; }
.week-header, .week-grid { max-width: 36.25rem; margin-inline: auto; }
.week-header { display: grid; grid-template-columns: 44px 1fr 44px; gap: .4rem; align-items: center; text-align: center; margin-bottom: .65rem; }
.week-header button { font-size: 1.55rem; line-height: 1; }
button, input { min-height: 44px; border: 1px solid #aabfbd; border-radius: .55rem; color: inherit; background: white; font: inherit; }
button { cursor: pointer; }
button:disabled { opacity: .45; cursor: default; }
.week-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: clamp(.2rem, 1vw, .5rem); }
.day-tile { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .13rem; width: 100%; min-width: 0; aspect-ratio: 1; max-height: 76px; padding: .2rem 0; font-size: .74rem; line-height: 1.15; }
.day-tile b { font-size: clamp(1.03rem, 2.5vw, 1.5rem); }
.day-tile small { font-size: .75rem; font-weight: 700; }
.day-tile[aria-pressed="true"] { box-shadow: inset 0 0 0 2px #132f39; }
.open { background: #d8f3e5; color: #104d37; border-color: #7bad95; }
.pause, .closed { background: #ffecd1; color: #633b07; border-color: #d7ac6a; }
.annual { background: #fbe1df; color: #81292c; border-color: #d49294; }
.empty, .overlap { background: #edf1f2; color: #334c52; border-color: #b3c2c5; }
.legend { display: flex; flex-wrap: wrap; gap: .35rem 1rem; padding: 0; list-style: none; font-size: .8rem; }
.legend li { display: flex; align-items: center; gap: .4rem; }
.swatch { width: .8rem; height: .8rem; border: 1px solid; border-radius: .2rem; }
.selected { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: .5rem; }
.selected p { margin: 0; }
.selected label { display: flex; align-items: center; flex-wrap: wrap; gap: .4rem; font-size: .83rem; }
.selected input { padding: .35rem; font-size: 1rem; }
:focus-visible { outline: 3px solid #73501e; outline-offset: 2px; }
@media (max-width: 360px) { .day-tile { gap: 0; } }
</style>
