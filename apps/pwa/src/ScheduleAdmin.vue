<script setup lang="ts">
import { computed, ref } from 'vue'

type Interval = { from: string; to: string }
type ScheduleDraft = {
  id: number
  name: string
  startsOn: string
  endsOn: string
  weekdays: number[]
  closed: boolean
  intervals: Interval[]
}

const weekdays = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
const date = ref('')
const mode = ref<'day' | 'period'>('day')
const name = ref('')
const startsOn = ref('')
const endsOn = ref('')
const selectedWeekdays = ref<number[]>([])
const closed = ref(false)
const intervals = ref<Interval[]>([{ from: '', to: '' }])
const drafts = ref<ScheduleDraft[]>([])
const validationError = ref('')
let nextId = 1

const dateFormat = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'long',
  timeZone: 'UTC',
})

function formatDate(value: string) {
  return dateFormat.format(new Date(value + 'T00:00:00Z'))
}

const preview = computed(() => {
  const weekday = new Date(date.value + 'T00:00:00Z').getUTCDay()
  const matches = drafts.value.filter(draft =>
    draft.startsOn <= date.value && date.value <= draft.endsOn
      && (!draft.weekdays.length || draft.weekdays.includes(weekday)),
  )
  if (matches.some(draft => draft.closed && !draft.weekdays.length)
    || (matches.length > 0 && matches.every(draft => draft.closed))) {
    return { state: 'closed', intervals: [] }
  }
  if (matches.length > 1) return { state: 'overlap', intervals: [] }
  const first = matches[0]
  return first ? { state: 'open', intervals: first.intervals } : { state: 'empty', intervals: [] }
})

function saveDraft() {
  validationError.value = ''
  const recurring = mode.value === 'period'
  if (recurring && !name.value.trim()) {
    validationError.value = 'Indiquez un nom pour la période.'
    return
  }
  if (recurring && (endsOn.value < startsOn.value || !selectedWeekdays.value.length)) {
    validationError.value = 'Vérifiez les dates de la période et sélectionnez au moins un jour.'
    return
  }
  if (!closed.value && intervals.value.some(({ from, to }) => !from || !to || from >= to)) {
    validationError.value = 'Chaque créneau doit se terminer après son début, le même jour.'
    return
  }
  drafts.value.push({
    id: nextId++,
    name: recurring ? name.value.trim() : formatDate(startsOn.value),
    startsOn: startsOn.value,
    endsOn: recurring ? endsOn.value : startsOn.value,
    weekdays: recurring ? [...selectedWeekdays.value] : [],
    closed: closed.value,
    intervals: closed.value ? [] : intervals.value.map(interval => ({ ...interval })),
  })
  date.value = startsOn.value
  startsOn.value = ''
}
</script>

<template>
  <p class="connection">Les brouillons restent dans cette session. La publication des horaires attend la connexion au serveur.</p>
  <div class="columns">
    <section aria-labelledby="schedule-preview-title">
      <h2 id="schedule-preview-title">Consulter une date</h2>
      <label>Date <input v-model="date" type="date" min="0001-01-01" max="9999-12-31" /></label>
      <div v-if="date" role="status">
        <p v-if="preview.state === 'closed'"><strong>Fermé · Réservations indisponibles</strong></p>
        <p v-else-if="preview.state === 'overlap'">Plusieurs brouillons correspondent à cette date. Vérifiez les périodes.</p>
        <template v-else-if="preview.state === 'open'">
          <p><strong>Ouvert</strong></p>
          <ul><li v-for="(interval, index) in preview.intervals" :key="index">{{ interval.from }} – {{ interval.to }}</li></ul>
        </template>
        <p v-else>Aucun brouillon pour cette date.</p>
      </div>
    </section>

    <section aria-labelledby="season-draft-title">
      <h2 id="season-draft-title">Programmer les horaires</h2>
      <form @submit.prevent="saveDraft" @input="validationError = ''">
        <label>Programmation
          <select v-model="mode">
            <option value="day">Une date</option>
            <option value="period">Une période récurrente</option>
          </select>
        </label>
        <label v-if="mode === 'period'">Nom de la période <input v-model="name" required /></label>
        <div class="dates">
          <label>{{ mode === 'day' ? 'Date' : 'Début' }} <input v-model="startsOn" type="date" min="0001-01-01" max="9999-12-31" required /></label>
          <label v-if="mode === 'period'">Fin <input v-model="endsOn" type="date" min="0001-01-01" max="9999-12-31" required /></label>
        </div>
        <fieldset v-if="mode === 'period'">
          <legend>Jours concernés</legend>
          <div class="actions">
            <label v-for="day in [1, 2, 3, 4, 5, 6, 0]" :key="day" class="check">
              <input v-model="selectedWeekdays" type="checkbox" :value="day" /> {{ weekdays[day] }}
            </label>
          </div>
        </fieldset>
        <label class="check"><input v-model="closed" type="checkbox" /> Restaurant fermé</label>
        <fieldset v-if="!closed">
          <legend>Créneaux d’ouverture</legend>
          <div v-for="(interval, index) in intervals" :key="index" class="dates interval">
            <label>Ouverture <input v-model="interval.from" type="time" required /></label>
            <label>Fermeture <input v-model="interval.to" type="time" required /></label>
            <button v-if="intervals.length > 1" type="button" @click="intervals.splice(index, 1)">Retirer</button>
          </div>
          <button type="button" @click="intervals.push({ from: '', to: '' })">Ajouter un créneau</button>
        </fieldset>
        <p v-else>Les réservations seront indisponibles sur les dates concernées.</p>
        <p v-if="validationError" class="error" role="alert">{{ validationError }}</p>
        <button class="primary" type="submit">Enregistrer le brouillon</button>
      </form>
    </section>
    <section v-if="drafts.length" aria-labelledby="drafts-title" class="drafts">
      <h2 id="drafts-title">Brouillons de programmation</h2>
      <div v-for="draft in drafts" :key="draft.id" class="draft">
        <strong>{{ draft.name }} · {{ draft.closed ? 'Fermé' : 'Ouvert' }}</strong>
        <p v-if="draft.weekdays.length">Du {{ formatDate(draft.startsOn) }} au {{ formatDate(draft.endsOn) }} · {{ draft.weekdays.map(day => weekdays[day]).join(', ') }}</p>
        <p v-if="!draft.closed">{{ draft.intervals.map(({ from, to }) => from + ' – ' + to).join(' · ') }}</p>
        <button type="button" @click="drafts = drafts.filter(entry => entry.id !== draft.id)">Retirer le brouillon</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.connection { margin-block: 0 1rem; }
.columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; gap: 1rem; }
section { padding: 1rem; background: white; border: 1px solid #dae3e2; border-radius: 1rem; min-width: 0; }
h2 { font-size: 1.15rem; margin: 0 0 1rem; }
.dates { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr)); gap: .5rem; }
.actions { display: flex; gap: .5rem; flex-wrap: wrap; }
label { display: grid; gap: .3rem; margin-bottom: .8rem; font-weight: 600; }
button, input, select { font: inherit; color: inherit; background: white; min-height: 44px; border: 1px solid #aabfbd; border-radius: .55rem; padding: .45rem .6rem; }
input { width: 100%; min-width: 0; }
fieldset { border: 0; padding: 0; margin: 0 0 .85rem; min-width: 0; }
legend { font-weight: 600; margin-bottom: .4rem; }
.check { display: flex; align-items: center; gap: .35rem; }
.check input { min-height: 0; width: 1.1rem; height: 1.1rem; accent-color: #006961; }
.interval { align-items: start; margin-bottom: .5rem; }
.drafts { grid-column: 1 / -1; }
button { cursor: pointer; }
.primary { color: white; background: #006961; border-color: #006961; }
.draft { padding: .75rem; margin-top: 1rem; background: #f4f6f5; border-radius: .55rem; overflow-wrap: anywhere; }
.draft p { margin-block: .4rem; }
.error { color: #8a321e; }
:focus-visible { outline: 3px solid #a75c15; outline-offset: 2px; }
@media (max-width: 670px) { .columns { grid-template-columns: 1fr; } }
</style>
