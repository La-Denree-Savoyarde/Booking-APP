<script setup lang="ts">
import StaffButton from '../components/StaffButton.vue'
import StaffDialog from '../components/StaffDialog.vue'
import { inject, computed, nextTick, onDeactivated, ref } from 'vue'
import { useMinuteClock } from '../../../../packages/shared/useMinuteClock'
import { formatDay, restaurantToday } from '../../../../packages/shared/dates'
import { seasonEnd, seasonBoundary, beforeSeason, offSeasonEnd } from '../../../../packages/shared/season'
import PeriodPicker from '../components/PeriodPicker.vue'
import '../adminForms.css'
import type { Closure, PublicSchedule } from '../bookingApi'
import { useSchedulePublication } from '../useSchedulePublication'
import {
  hasOverlap,
  intervalsForDay as forDay,
  overlappingClosures,
  scheduleForDate,
  type Interval,
} from '../schedule'

const offline = inject('offline', ref(false))
const props = defineProps<{ admin: boolean; scheduleError: string }>()
const emit = defineEmits<{ reload: [] }>()
const schedule = defineModel<PublicSchedule>('schedule')
const publication = useSchedulePublication(schedule, () => emit('reload'))
const limit = computed(() => seasonEnd(schedule.value))
const names = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
const week = [1, 2, 3, 4, 5, 6, 0]
const { now } = useMinuteClock()
const today = computed(() => restaurantToday(now.value))
onDeactivated(() => dialog.value?.close())
const format = (date: string) => formatDay(date, { day: 'numeric', month: 'short', year: 'numeric' })
const text = (slots: Interval[], sittings?: string[]) =>
  slots.map((s) => s.from + ' – ' + s.to).join('\n') || sittings?.join(' · ') || 'Fermé'
const published = computed(() => {
  const { intervals, sittings } = scheduleForDate(today.value, [], schedule.value)
  return text(intervals, sittings)
})
const closures = computed(() =>
  (schedule.value?.upcoming_closures ?? []).filter((c) => c.end_date >= today.value),
)
const dialog = ref<InstanceType<typeof StaffDialog>>()
const editNumber = ref(0)
const mode = ref<'weekly' | 'closure' | 'season'>('weekly')
const day = ref(1),
  selected = ref<number[]>([])
const open = ref(true),
  slots = ref<Interval[]>([])
const start = ref(''),
  end = ref(''),
  reason = ref('')
const busy = ref(false),
  error = ref(''),
  notice = ref('')
let baseline: PublicSchedule | undefined
const empty = () => ({ from: '', to: '' })
const weekly = computed(() => mode.value === 'weekly')
const season = computed(() => mode.value === 'season')
const targets = computed(() =>
  week.filter((d) => (weekly.value && d === day.value) || selected.value.includes(d)),
)
const weeklyChanges = computed(() => {
  const next = open.value ? [...slots.value].sort((a, b) => a.from.localeCompare(b.from)) : []
  return targets.value
    .map((day) => ({
      day,
      before: text(forDay(baseline, day)),
      after: text(next),
    }))
    .filter((change) => change.before !== change.after)
})
const title = computed(() =>
  weekly.value
    ? 'Le ' + names[day.value].toLowerCase()
    : season.value
      ? 'Horaires de saison'
      : 'Fermeture exceptionnelle',
)
const invalid = computed(() => {
  if (!weekly.value && (!start.value || !end.value || end.value < start.value))
    return 'Choisissez une fin égale ou postérieure au début.'
  if (season.value) {
    if (!targets.value.length) return 'Choisissez au moins un jour.'
    if (end.value < today.value) return 'Cette période est terminée.'
    if (open.value && hasOverlap(slots.value)) return 'Des services se chevauchent.'
    if (start.value < today.value) return 'Choisissez une ouverture à partir d’aujourd’hui.'
    if (schedule.value?.weekly_hours.length || limit.value)
      return 'Une semaine est déjà publiée. Modifiez ses jours ou retirez la saison avant de programmer une autre ouverture.'
  }
  if (
    mode.value !== 'closure' &&
    open.value &&
    (!slots.value.length || slots.value.some((s) => !s.from || !s.to || s.to <= s.from))
  )
    return 'Chaque service doit avoir une heure de fermeture après son ouverture, le même jour.'
  return ''
})
const warning = computed(() => {
  const messages: string[] = []
  if (mode.value !== 'closure' && open.value && hasOverlap(slots.value))
    messages.push('Des services se chevauchent.')
  if (!weekly.value) {
    if (end.value && end.value < today.value)
      messages.push('Cette période est passée. Le site ne la montrera plus.')
    if (overlappingClosures(start.value, end.value, closures.value).length)
      messages.push('Une fermeture existe déjà sur cette période.')
  }
  return messages.join(' ')
})
async function edit(kind: typeof mode.value, d = 1) {
  if (!props.admin || busy.value) return
  baseline = schedule.value
  editNumber.value++
  mode.value = kind
  day.value = d
  selected.value = kind === 'season' ? [...week] : []
  start.value = end.value = today.value
  reason.value = ''
  slots.value = kind === 'weekly' ? forDay(schedule.value, d) : []
  open.value = kind !== 'weekly' || !!slots.value.length
  if (!slots.value.length) slots.value = [empty()]
  error.value = notice.value = ''
  await nextTick()
  dialog.value?.showModal()
}
async function run(action: () => Promise<string>) {
  if (busy.value) return
  busy.value = true
  error.value = notice.value = ''
  try {
    notice.value = await action()
    dialog.value?.close()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Enregistrement impossible. Réessayez.'
  } finally {
    busy.value = false
  }
}
function save() {
  if (!props.admin || invalid.value || !schedule.value || (weekly.value && !weeklyChanges.value.length))
    return
  const intervals = open.value ? slots.value.map((slot) => ({ ...slot })) : []
  void run(async () => {
    if (weekly.value) {
      if (!baseline) throw new Error('Rechargez les horaires avant de publier.')
      const days = weeklyChanges.value.map((change) => change.day)
      await publication.publishWeek(baseline, days, intervals)
      return 'Horaires publiés pour ' + days.map((d) => names[d].toLowerCase()).join(', ') + '.'
    }
    if (season.value) {
      const period = { start: start.value, end: end.value, days: targets.value, intervals }
      await publication.publishSeason(period, today.value)
      return 'Horaires publiés du ' + format(period.start) + ' au ' + format(period.end) + ' inclus.'
    }
    const closure = await publication.addClosure({
      start_date: start.value,
      end_date: end.value,
      reason: reason.value.trim(),
    })
    return (
      'Fermeture publiée du ' + format(closure.start_date) + ' au ' + format(closure.end_date) + ' inclus.'
    )
  })
}
function remove(closure: Closure) {
  const id = closure.id
  if (
    !props.admin ||
    !id ||
    !window.confirm(
      'Retirer du site la fermeture du ' +
        format(closure.start_date) +
        ' au ' +
        format(closure.end_date) +
        ' ?',
    )
  )
    return
  void run(async () => {
    await publication.removeClosure(id)
    return 'Fermeture retirée du site.'
  })
}
function removeSeason() {
  const boundary = limit.value
  if (
    !props.admin ||
    !boundary ||
    !window.confirm(
      'Retirer la saison et fermer tous les jours de la semaine ? Les autres fermetures seront conservées.',
    )
  )
    return
  void run(async () => {
    await publication.removeSeason(boundary)
    return 'Saison retirée. La semaine est fermée.'
  })
}
</script>

<template>
  <section class="admin">
    <div class="row">
      <h1>Mes horaires</h1>
      <button class="plain" :disabled="busy" @click="$emit('reload')">Actualiser</button>
    </div>
    <p v-if="scheduleError" role="alert">{{ scheduleError }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="notice" class="note" role="status">{{ notice }}</p>
    <p v-if="!schedule && !scheduleError" role="status">Chargement des horaires…</p>
    <template v-if="schedule">
      <div class="note">
        <small>Sur le site aujourd’hui · {{ format(today) }}</small>
        <strong class="times today">{{ published }}</strong>
        <small v-for="c in closures.filter((c) => c.start_date <= today)" :key="c.id">{{
          seasonBoundary(c, limit) && c.id !== limit?.id
            ? beforeSeason
            : c.reason || 'Fermeture exceptionnelle'
        }}</small>
      </div>
      <h3>Semaine publiée sur le site</h3>
      <small v-if="!admin">Consultation uniquement</small>
      <div class="box">
        <component
          :is="admin ? 'button' : 'div'"
          v-for="d in week"
          :key="d"
          class="line row"
          :disabled="admin && (busy || offline)"
          @click="edit('weekly', d)"
        >
          <strong class="grow">{{ names[d] }}</strong><span class="times">{{
            text(forDay(schedule, d), schedule.services_by_day?.[d])
          }}</span>
          <span v-if="admin" class="edit">Modifier</span>
        </component>
      </div>
      <template v-if="admin">
        <h3>Pour quelques jours ou une saison</h3>
        <button class="wide" :disabled="busy || offline" @click="edit('closure')">
          Fermer pour un jour ou des congés
        </button>
        <button class="wide" :disabled="busy || offline" @click="edit('season')">
          Programmer des horaires de la saison
        </button>
        <small
          >Une seule saison à la fois, à partir d’une semaine vide. Modifiez ensuite chaque jour dans la
          semaine publiée.</small
        >
      </template>
      <h3>Fermetures publiées</h3>
      <p v-if="!closures.length">Aucune fermeture prévue.</p>
      <div v-else class="box">
        <div v-for="c in closures" :key="c.id" class="line row closure">
          <div class="grow">
            {{ seasonBoundary(c, limit) && c.id !== limit?.id ? beforeSeason : c.reason || 'Fermeture'
            }}<small>{{
              c.end_date === offSeasonEnd
                ? 'À partir du ' + format(c.start_date)
                : format(c.start_date) + ' au ' + format(c.end_date) + ' inclus'
            }}</small>
          </div>
          <button
            v-if="admin && c.id && !seasonBoundary(c, limit)"
            class="danger"
            :disabled="busy || offline"
            @click="remove(c)"
          >
            Retirer
          </button>
        </div>
      </div>
      <template v-if="admin && limit?.id">
        <StaffButton variant="danger" wide :disabled="offline || busy" @click="removeSeason"
          >Retirer la saison et fermer la semaine</StaffButton
        >
      </template>
    </template>
    <StaffDialog v-if="admin" ref="dialog" title-id="hours-title" :title="title" :busy="busy">
      <form @submit.prevent="save">
        <fieldset :disabled="busy || offline">
          <small v-if="weekly">Chaque semaine, sauf fermeture exceptionnelle.</small>
          <template v-else>
            <p v-if="season" class="warning">
              Les jours cochés ouvriront uniquement pendant la période. Le restaurant restera fermé après la
              saison jusqu’à une nouvelle programmation. Les fermetures exceptionnelles restent prioritaires.
            </p>
            <PeriodPicker :key="editNumber" v-model:start="start" v-model:end="end" />
            <label v-if="!season"
              >Motif affiché sur le site (facultatif)<input v-model="reason" maxlength="255"
            /></label>
          </template>
          <template v-if="mode !== 'closure'">
            <template v-if="season"
              ><h3>Quels jours ?</h3>
              <label v-for="d in week" :key="d" class="check"
                ><input v-model="selected" type="checkbox" :value="d" />{{ names[d] }}</label
              >
            </template>
            <div v-if="!season" class="row">
              <button
                type="button"
                class="choice"
                :class="{ primary: open }"
                :aria-pressed="open"
                @click="open = true"
              >
                Ouvert
              </button>
              <button
                type="button"
                class="choice"
                :class="{ primary: !open }"
                :aria-pressed="!open"
                @click="open = false"
              >
                Fermé
              </button>
            </div>
            <template v-if="open">
              <div v-for="(s, i) in slots" :key="i" class="row slot">
                <label class="grow">Ouverture<input v-model="s.from" type="time" required /></label>
                <label class="grow">Fermeture<input v-model="s.to" type="time" required /></label>
                <button
                  v-if="slots.length > 1"
                  type="button"
                  class="plain"
                  :aria-label="'Retirer le service ' + (i + 1)"
                  @click="slots.splice(i, 1)"
                >
                  ✕
                </button>
              </div>
              <button type="button" class="wide" @click="slots.push(empty())">
                + Ajouter un autre service
              </button>
            </template>
            <details v-if="weekly" :key="day">
              <summary>Appliquer aussi à d’autres jours</summary>
              <label v-for="d in week.filter((n) => n !== day)" :key="d" class="check"
                ><input v-model="selected" type="checkbox" :value="d" />{{ names[d] }}</label
              >
            </details>
            <div v-if="season" class="note">
              <b>{{ targets.map((d) => names[d]).join(', ') }}</b> · aperçu
              <div class="times">{{ open ? text(slots) : 'Fermé' }}</div>
            </div>
          </template>
          <p v-if="mode === 'closure' && !invalid && start && end" class="warning" role="status">
            Le restaurant apparaîtra fermé du {{ format(start) }} au {{ format(end) }} inclus.
            {{ reason.trim() ? 'Motif public · ' + reason : 'Aucun motif ne sera affiché.' }}
          </p>
          <p v-if="warning" class="warning">{{ warning }} Vous pouvez continuer.</p>
          <p v-if="invalid" role="status">{{ invalid }}</p>
          <p v-if="error" role="alert">{{ error }}</p>
          <div v-if="weekly && !invalid" class="note">
            <strong>{{ weeklyChanges.length ? 'Changements à publier' : 'Aucun horaire modifié' }}</strong>
            <p v-for="change in weeklyChanges" :key="change.day">
              <b>{{ names[change.day] }}</b> · {{ change.before }} → {{ change.after }}
            </p>
          </div>
          <StaffButton
            type="submit"
            variant="primary"
            wide
            :disabled="!!invalid || (weekly && !weeklyChanges.length)"
            >{{
              busy
                ? 'Enregistrement…'
                : weekly
                  ? 'Publier ces horaires'
                  : season
                    ? 'Publier les horaires de la saison'
                    : 'Publier la fermeture'
            }}</StaffButton
          >
        </fieldset>
      </form>
    </StaffDialog>
  </section>
</template>
<style scoped>
.times {
  white-space: pre-line;
  font-variant-numeric: tabular-nums;
  font-weight: 500;
}
.today {
  display: block;
  margin-top: 0.3rem;
  font-size: 1.2rem;
}
.edit {
  text-decoration: underline;
  color: var(--pine);
  font-size: 0.84rem;
}
.choice {
  flex: 1;
  margin-top: 0.75rem;
}
.admin .slot {
  align-items: flex-end;
  gap: 0.35rem;
  margin-top: 0.75rem;
}
.slot label.grow {
  margin: 0;
}
.slot .plain {
  flex: none;
  width: 44px;
}
.admin input[type='time'] {
  padding: 0.3rem;
}
@media (max-width: 359px) {
  .admin .slot {
    gap: 0.2rem;
  }
  .admin input[type='time'] {
    padding-inline: 0.15rem;
  }
}
.closure {
  border-inline-start: 4px solid #99451b;
  padding-left: 0.75rem;
}
.admin summary {
  padding-block: 0.75rem;
}
</style>
