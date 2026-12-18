<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatDay } from '../../../../packages/shared/dates'
import { matchesBooking } from '../bookingSearch'
import type { DayCache } from '../dayCache'
import type { Booking } from '../reservations'
import { statusLabels } from '../reservationSummary'
import BookingSearch from './BookingSearch.vue'

const props = defineProps<{ cache: DayCache; dates: string[]; failedDays: Set<string>; loading: boolean }>()
defineEmits<{ select: [Booking] }>()
const query = ref('')
const loaded = computed(
  () => props.dates.filter((date) => props.cache.entries.has(date) && !props.failedDays.has(date)).length,
)
const results = computed(() => {
  const matches = matchesBooking(query.value)
  return [...props.cache.entries.values()]
    .flatMap((day) => day.rows.filter(matches))
    .sort(
      (a, b) => a.booking_date.localeCompare(b.booking_date) || a.service_time.localeCompare(b.service_time),
    )
})
</script>
<template>
  <div class="calendar-search">
    <BookingSearch v-model="query" />
    <section v-if="query.trim()" aria-label="Résultats de recherche">
      <p role="status">
        {{ results.length }} {{ results.length === 1 ? 'résultat' : 'résultats' }} sur
        {{ cache.entries.size }} {{ cache.entries.size === 1 ? 'jour' : 'jours' }} en mémoire.
        <small
          >Période affichée · {{ loaded }} / {{ dates.length }} jours lus{{
            loading ? ' · Chargement…' : ''
          }}</small
        >
      </p>
      <button v-for="row in results" :key="row.id" type="button" @click="$emit('select', row)">
        <span>{{ row.customer_name }} · {{ row.party_size }} pers.</span>
        <small
          >{{ formatDay(row.booking_date, { dateStyle: 'medium' }) }} · {{ row.service_time }} ·
          {{ row.table_label ? 'Table ' + row.table_label : 'Sans table' }} ·
          {{ statusLabels[row.status] }}</small
        >
      </button>
    </section>
  </div>
</template>
<style scoped>
.calendar-search {
  margin-bottom: 12px;
}
p,
small {
  display: block;
  font-size: 0.9rem;
  color: var(--soft);
}
button {
  display: block;
  width: 100%;
  min-height: var(--control-height);
  padding: 0.75rem;
  border-bottom: 1px solid var(--line);
  background: var(--paper);
  text-align: left;
  overflow-wrap: anywhere;
}
button span {
  font-weight: 600;
}
</style>
