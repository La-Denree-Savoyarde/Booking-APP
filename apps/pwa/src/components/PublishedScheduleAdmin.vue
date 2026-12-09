<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { hasOverlap, overlappingClosures } from '../schedule'
import { ApiError, bookingApi, type OpeningSlot, type PublicSchedule } from '../bookingApi'

const schedule = defineModel<PublicSchedule>({ required: true })
const props = defineProps<{ mode: 'weekly' | 'closure'; day: string }>()
const emit = defineEmits<{ selectDay: [day: string] }>()
const weekdays = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
const slots = ref<OpeningSlot[]>([])
const weekday = ref(0)
const daySlots = computed(() => slots.value.filter(slot => slot.day_of_week === weekday.value))
const startDate = ref('')
const endDate = ref('')
const reason = ref('')
const error = ref('')
const notice = ref('')
const busy = ref(false)
const formatDate = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' })

const week = computed(() => [1, 2, 3, 4, 5, 6, 0].map(day => {
  const intervals = slots.value.filter(slot => slot.day_of_week === day)
    .map(slot => ({ from: slot.open_time, to: slot.close_time }))
  return {
    day,
    label: weekdays[day],
    hours: intervals.map(slot => (slot.from || '…') + ' – ' + (slot.to || '…')).join(' · ') || 'Fermé',
    overlap: hasOverlap(intervals),
    invalid: intervals.some(slot => !slot.from || !slot.to || slot.from >= slot.to),
  }
}))
const conflicts = computed(() => week.value.filter(day => day.overlap).map(day => day.label))
const invalidDays = computed(() => week.value.filter(day => day.invalid).map(day => day.label))
const closureConflicts = computed(() => overlappingClosures(startDate.value, endDate.value, schedule.value.upcoming_closures))
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date())
const hourKey = (hours: OpeningSlot[]) => hours.map(slot => [slot.day_of_week, slot.open_time, slot.close_time].join('/')).join('|')
const dirty = computed(() => hourKey(slots.value) !== hourKey(schedule.value.weekly_hours))

watch(() => props.day, day => {
  weekday.value = new Date(day).getUTCDay()
  startDate.value = day
  endDate.value = day
}, { immediate: true })
watch(() => props.mode, () => {
  error.value = ''
  notice.value = ''
})

function resetHours() {
  slots.value = schedule.value.weekly_hours.map(({ day_of_week, open_time, close_time }) => ({ day_of_week, open_time, close_time }))
}
watch(() => schedule.value.weekly_hours, resetHours, { immediate: true })

async function save(action: () => Promise<string>) {
  if (busy.value) return
  error.value = ''
  notice.value = ''
  busy.value = true
  try {
    notice.value = await action()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Une erreur est survenue.'
  } finally {
    busy.value = false
  }
}

function saveHours() {
  void save(async () => {
    if (slots.value.some(slot => !slot.open_time || !slot.close_time || slot.open_time >= slot.close_time)) {
      throw new Error('Chaque créneau doit se terminer après son début, le même jour.')
    }
    const result = await bookingApi.saveHours([...slots.value].sort((a, b) => a.day_of_week - b.day_of_week || a.open_time.localeCompare(b.open_time)))
    schedule.value = { ...schedule.value, weekly_hours: result.slots }
    return 'Horaires hebdomadaires enregistrés.'
  })
}

function createClosure() {
  void save(async () => {
    if (!startDate.value || !endDate.value) throw new Error('Renseignez les deux dates.')
    if (endDate.value < startDate.value) throw new Error('La date de fin doit être égale ou postérieure au début.')
    const closure = await bookingApi.createClosure({
      start_date: startDate.value, end_date: endDate.value, reason: reason.value.trim(),
    })
    if (closure.end_date < today()) {
      reason.value = ''
      return 'Fermeture passée enregistrée. Le serveur ne la renvoie pas dans la liste des fermetures en cours ou à venir.'
    }
    schedule.value = {
      ...schedule.value,
      upcoming_closures: [...schedule.value.upcoming_closures, closure]
        .sort((left, right) => left.start_date.localeCompare(right.start_date)),
    }
    emit('selectDay', closure.start_date)
    endDate.value = closure.start_date
    reason.value = ''
    return 'Fermeture enregistrée.'
  })
}

function refreshClosures() {
  void save(async () => {
    const result = await bookingApi.closures()
    schedule.value = { ...schedule.value, upcoming_closures: result.closures }
    return 'Fermetures actualisées.'
  })
}

function deleteClosure(id: string) {
  if (!window.confirm('Supprimer cette fermeture exceptionnelle ?')) return
  void save(async () => {
    try {
      await bookingApi.deleteClosure(id)
    } catch (cause) {
      if (!(cause instanceof ApiError) || cause.status !== 404) throw cause
    }
    schedule.value = { ...schedule.value, upcoming_closures: schedule.value.upcoming_closures.filter(closure => closure.id !== id) }
    return 'Fermeture supprimée.'
  })
}
</script>

<template>
  <div :aria-busy="busy" @input="error = notice = ''">
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="notice" role="status">{{ notice }}</p>
    <form v-if="mode === 'weekly'" @submit.prevent="saveHours">
      <fieldset :disabled="busy">
        <legend>Choisissez un jour à modifier</legend>
        <div class="week">
          <button v-for="entry in week" :key="entry.day" type="button"
            :aria-pressed="weekday === entry.day" @click="weekday = entry.day">
            <strong>{{ entry.label }}</strong><span>{{ entry.hours }}</span>
          </button>
        </div>
        <h3>{{ weekdays[weekday] }}</h3>
        <p v-if="!daySlots.length" class="muted">Fermé ce jour</p>
        <div v-for="(slot, index) in daySlots" :key="index" class="row">
          <label>Ouverture <input v-model="slot.open_time" type="time" required /></label>
          <label>Fermeture <input v-model="slot.close_time" type="time" required /></label>
          <button type="button" @click="slots.splice(slots.indexOf(slot), 1)">Retirer</button>
        </div>
        <div class="actions">
          <button type="button" @click="slots.push({ day_of_week: weekday, open_time: '', close_time: '' })">Ajouter un créneau</button>
        </div>
        <p v-if="invalidDays.length" class="error" role="alert">
          {{ invalidDays.join(', ') }} · Renseignez les deux heures, avec une fermeture après l’ouverture le même jour.
        </p>
        <p v-if="conflicts.length" class="warning" role="status">
          Des créneaux se chevauchent ({{ conflicts.join(', ') }}). Vous pouvez tout de même publier la semaine.
        </p>
        <p class="muted">{{ dirty ? 'Modifications en attente. L’enregistrement publie toute la semaine sur le site.' : 'Semaine publiée sur le site.' }}</p>
        <div class="actions">
          <button class="primary" type="submit" :disabled="!dirty || !!invalidDays.length">Enregistrer la semaine type</button>
          <button type="button" :disabled="!dirty" @click="resetHours(); error = notice = ''">Annuler les modifications</button>
        </div>
      </fieldset>
    </form>
    <template v-else>
      <form @submit.prevent="createClosure">
        <fieldset :disabled="busy">
          <div class="row">
            <label>Début <input v-model="startDate" type="date" min="0001-01-01" max="9999-12-31" required /></label>
            <label>Fin <input v-model="endDate" type="date" :min="startDate || '0001-01-01'" max="9999-12-31" required /></label>
          </div>
          <label>Motif public (facultatif) <input v-model="reason" maxlength="255" /></label>
          <p v-if="endDate && startDate && endDate < startDate" class="error" role="alert">La fin doit être égale ou postérieure au début.</p>
          <p v-else-if="endDate && endDate < today()" class="warning" role="status">Cette fermeture est passée. Après publication, elle ne sera plus consultable ni supprimable dans le panneau.</p>
          <div v-if="closureConflicts.length" class="warning" role="status">
            Ces fermetures couvrent déjà une partie de cette période. Vous pouvez tout de même publier.
            <ul><li v-for="closure in closureConflicts" :key="closure.id">
              {{ formatDate.formatRange(new Date(closure.start_date), new Date(closure.end_date)) }} {{ closure.reason }}
            </li></ul>
          </div>
          <button class="primary" type="submit" :disabled="!startDate || !endDate || endDate < startDate">Publier la fermeture</button>
        </fieldset>
      </form>
      <details open>
        <summary>Fermetures enregistrées ({{ schedule.upcoming_closures.length }})</summary>
        <ul v-if="schedule.upcoming_closures.length">
          <li v-for="closure in schedule.upcoming_closures" :key="closure.id">
            <p>{{ formatDate.formatRange(new Date(closure.start_date), new Date(closure.end_date)) }}</p>
            <strong>{{ closure.start_date > today() ? 'À venir' : closure.end_date < today() ? 'Terminée' : 'En cours' }}</strong>
            <p v-if="closure.reason">{{ closure.reason }}</p>
            <button type="button" :disabled="busy" @click="emit('selectDay', closure.start_date)">Voir au calendrier</button>
            <button type="button" :disabled="busy" @click="deleteClosure(closure.id)">Supprimer</button>
          </li>
        </ul>
        <p v-else class="muted">Aucune fermeture en cours ou à venir.</p>
        <button type="button" :disabled="busy" @click="refreshClosures">Actualiser la liste</button>
      </details>
    </template>
  </div>
</template>

<style scoped>
.week { display: grid; gap: .3rem; margin-top: .6rem; }
.week button { display: flex; justify-content: space-between; gap: .5rem; text-align: right; }
.week button[aria-pressed="true"] { background: #e0f5ee; border-color: #006961; }
.warning { background: #ffebc7; color: #694510; padding: .75rem; margin-block: .8rem; border-radius: .55rem; }
button:disabled { opacity: .55; cursor: default; }
fieldset { min-width: 0; padding: 0; margin: 0; border: 0; }
label { display: grid; gap: .3rem; margin-bottom: .65rem; font-weight: 600; font-size: .88rem; }
.row, .actions { display: flex; flex-wrap: wrap; gap: .5rem; }
.row label { flex: 1 1 7rem; }
.row button { align-self: end; margin-bottom: .65rem; }
input, select, button { min-width: 0; min-height: 44px; padding: .45rem .6rem; font: inherit; color: inherit; border: 1px solid #aabfbd; border-radius: .55rem; background: white; }
input, select { width: 100%; font-size: 1rem; }
button { cursor: pointer; }
.primary { color: white; background: #006961; border-color: #006961; }
.error { color: #8a321e; }
.muted { color: #526768; font-size: .9rem; }
details { border-top: 1px solid #e1e9e7; margin-top: .9rem; padding-top: .75rem; }
summary { cursor: pointer; font-weight: 600; margin-bottom: .6rem; }
ul { padding: 0; list-style: none; }
li { border-top: 1px solid #dae3e2; padding-block: .6rem; overflow-wrap: anywhere; }
p { margin-block: .35rem .65rem; }
:focus-visible { outline: 3px solid #a75c15; outline-offset: 2px; }
</style>
