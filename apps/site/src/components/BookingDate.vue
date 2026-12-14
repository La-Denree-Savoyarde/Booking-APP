<script setup lang="ts">
import { computed } from 'vue'
import { calendarKeys } from '../../../../packages/shared/calendarKeys'
import { monthStart, restaurantToday, shiftDay, shiftMonth, weekday } from '../../../../packages/shared/dates'
import { phone } from '../contact'
import { t } from '../publicLanguage'
import { dateLabel } from '../bookingLabels'

const props = defineProps<{ selected: string; servicesFor: (date: string) => string[] }>()
const emit = defineEmits<{ select: [date: string] }>()
const calendarMonth = defineModel<string>('month', { required: true })
const calendarDays = computed(() => {
  const month = calendarMonth.value
  const count = Number(shiftDay(shiftMonth(month, 1), -1).slice(-2))
  return Array.from({ length: count }, (_, index) => {
    const date = shiftDay(month, index)
    return { date, number: index + 1, bookable: props.servicesFor(date).length > 0 }
  })
})
const weekdayLabels = computed(() =>
  t('Lun Mar Mer Jeu Ven Sam Dim', 'Mon Tue Wed Thu Fri Sat Sun').split(' '),
)
function moveMonth(offset: number) {
  calendarMonth.value = shiftMonth(calendarMonth.value, offset)
}
</script>
<template>
  <div class="calendar-header">
    <button
      type="button"
      :aria-label="t('Mois précédent', 'Previous month')"
      :disabled="calendarMonth <= monthStart(restaurantToday())"
      @click="moveMonth(-1)"
    >
      ‹
    </button>
    <strong aria-live="polite">{{ dateLabel(calendarMonth, { month: 'long', year: 'numeric' }) }}</strong>
    <button type="button" :aria-label="t('Mois suivant', 'Next month')" @click="moveMonth(1)">›</button>
  </div>
  <div
    class="calendar-grid"
    @keydown="calendarKeys"
    role="group"
    :aria-label="t('Jours du mois', 'Days of the month')"
  >
    <span v-for="label in weekdayLabels" :key="label" aria-hidden="true">{{ label }}</span>
    <span v-for="index in weekday(calendarMonth)" :key="'empty-' + index" aria-hidden="true"></span>
    <button
      v-for="day in calendarDays"
      data-day
      :key="day.date"
      type="button"
      :aria-label="dateLabel(day.date)"
      :aria-pressed="day.date === selected && day.bookable"
      :disabled="!day.bookable"
      @click="emit('select', day.date)"
    >
      {{ day.number }}
    </button>
  </div>
  <p v-if="!calendarDays.some((day) => day.bookable)" role="status">
    {{
      t(
        'Aucun service publié ce mois-ci. Pour vous renseigner, appelez le',
        'No services are scheduled this month. For enquiries, call',
      )
    }}
    <a :href="phone.href">{{ phone.international }}</a>.
  </p>
</template>
<style scoped>
.calendar-header {
  display: grid;
  grid-template-columns: 44px 1fr 44px;
  gap: 0.5rem;
  text-align: center;
  align-items: center;
}
.calendar-header strong {
  text-transform: capitalize;
}
.calendar-header button {
  font-size: 1.5rem;
}
.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 0.2rem;
  text-align: center;
  align-items: center;
}
.calendar-grid span {
  font-size: 0.75rem;
  padding-block: 0.25rem;
}
.calendar-grid button,
.calendar-header button {
  padding: 0;
  min-height: 44px;
}
.calendar-grid button:disabled {
  color: #67584e;
  background: transparent;
  opacity: 0.65;
}
.calendar-grid button[aria-pressed='true'] {
  box-shadow:
    inset 0 0 0 2px #98262b,
    inset 0 0 0 4px white;
}
</style>
