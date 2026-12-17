<script setup lang="ts">
import { calendarKeys } from '../../../../packages/shared/calendarKeys'
import { computed, ref } from 'vue'

const start = defineModel<string>('start', { required: true })
const end = defineModel<string>('end', { required: true })
const month = ref(start.value.slice(0, 7))
const anchor = ref('')
const duration = computed(() => 1 + (Date.parse(end.value) - Date.parse(start.value)) / 86400000)
const first = computed(() => new Date(month.value + '-01T12:00:00Z'))
const label = computed(() =>
  first.value.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
)
const blanks = computed(() => (first.value.getUTCDay() + 6) % 7)
const dates = computed(() => {
  const last = new Date(first.value)
  last.setUTCMonth(last.getUTCMonth() + 1, 0)
  return Array.from(
    { length: last.getUTCDate() },
    (_, i) => month.value + '-' + String(i + 1).padStart(2, '0'),
  )
})
function move(n: number) {
  const d = new Date(first.value)
  d.setUTCMonth(d.getUTCMonth() + n)
  if (d.getUTCFullYear() >= 1 && d.getUTCFullYear() <= 9999) month.value = d.toISOString().slice(0, 7)
}
function select(a: string, b: string) {
  start.value = a < b ? a : b
  end.value = a < b ? b : a
  anchor.value = ''
}
function tap(d: string) {
  if (anchor.value) select(anchor.value, d)
  else {
    select(d, d)
    anchor.value = d
  }
}
function change(which: 'start' | 'end', event: Event) {
  const d = (event.target as HTMLInputElement).value
  if (which === 'start') start.value = d
  else end.value = d
  anchor.value = ''
  if (/^\d{4}-\d\d-\d\d$/.test(d)) month.value = d.slice(0, 7)
}
let drag: { id: number; from: string; moved: boolean; old: [string, string, string] } | undefined
function down(e: PointerEvent, d: string) {
  if (!e.isPrimary || e.button !== 0) return
  const button = e.currentTarget as HTMLButtonElement
  button.setPointerCapture(e.pointerId)
  drag = { id: e.pointerId, from: d, moved: false, old: [start.value, end.value, anchor.value] }
}
function slide(e: PointerEvent) {
  if (!drag || drag.id !== e.pointerId) return
  const d = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-period-day]')
    ?.dataset.periodDay
  if (!d || (!drag.moved && d === drag.from)) return
  drag.moved = true
  select(drag.from, d)
}
function finish(e: PointerEvent) {
  if (!drag || drag.id !== e.pointerId) return
  if (e.type === 'pointercancel') [start.value, end.value, anchor.value] = drag.old
  else if (!drag.moved) tap(drag.from)
  drag = undefined
}
</script>
<template>
  <p>Glissez horizontalement ou touchez la première puis la dernière date, même dans un autre mois.</p>
  <div class="box calendar">
    <div class="row">
      <button type="button" aria-label="Mois précédent" @click="move(-1)">‹</button>
      <strong aria-live="polite">{{ label }}</strong>
      <button type="button" aria-label="Mois suivant" @click="move(1)">›</button>
    </div>
    <div
      class="days"
      @keydown="calendarKeys"
      @pointermove="slide"
      @pointerup="finish"
      @pointercancel="finish"
    >
      <small v-for="d in ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']" :key="d">{{ d }}</small>
      <span v-for="n in blanks" :key="n"></span>
      <button
        v-for="(d, i) in dates"
        :key="d"
        type="button"
        data-day
        :data-period-day="d"
        :aria-label="i + 1 + ' ' + label"
        :aria-pressed="d >= start && d <= end"
        :class="{ edge: d === start || d === end }"
        @pointerdown="down($event, d)"
        @click="$event.detail === 0 && tap(d)"
      >
        {{ i + 1 }}
      </button>
    </div>
    <button type="button" class="wide" @click="select(dates[0], dates[dates.length - 1])">
      Sélectionner tout le mois
    </button>
  </div>
  <div class="row period-dates">
    <label class="grow"
      >Début<input
        type="date"
        min="0001-01-01"
        max="9999-12-31"
        required
        :value="start"
        @change="change('start', $event)"
    /></label>
    <label class="grow"
      >Fin incluse<input
        type="date"
        min="0001-01-01"
        max="9999-12-31"
        required
        :value="end"
        @change="change('end', $event)"
    /></label>
  </div>
  <strong v-if="duration > 0" role="status"
    >{{ duration }} jour{{ duration > 1 ? 's' : '' }} sélectionné{{ duration > 1 ? 's' : '' }}</strong
  >
  <small v-if="anchor">Touchez une autre date pour prolonger la sélection.</small>
</template>
<style scoped>
.calendar {
  padding: 0.45rem;
}
.calendar .row button {
  flex: none;
  width: 44px;
  font-size: 1.3rem;
  padding: 0;
}
.calendar strong::first-letter {
  text-transform: uppercase;
}
.days {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 3px 0;
  text-align: center;
  touch-action: pan-y pinch-zoom;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.days small {
  padding: 0.65rem 0 0.2rem;
}
.admin .days button {
  min-height: 44px;
  padding: 0;
  border: 0;
  border-radius: 50px;
  background: #f5f6f1;
}
.admin .days [aria-pressed='true'] {
  background: #dff1e8;
  border-radius: 6px;
}
.admin .days button.edge {
  background: #105949;
  color: white;
  border-radius: 50px;
}
.admin input {
  padding: 0.3rem;
}
.admin .period-dates {
  flex-wrap: wrap;
  margin: 0.75rem 0;
}
.period-dates label.grow {
  flex: 1 1 9rem;
  margin: 0;
}
</style>
