<script setup lang="ts">
import { computed, watch } from 'vue'
import { services, servicesForDate, intervalServices, type newBooking } from '../reservations'
import type { PublicSchedule } from '../bookingApi'
import { restaurantToday } from '../../../../packages/shared/dates'
const props = defineProps<{ draft: ReturnType<typeof newBooking>; customer?: boolean; schedule?: PublicSchedule }>()
const times = computed(() => props.schedule?.services_by_day || intervalServices
  ? servicesForDate(props.schedule, props.draft.booking_date)
  : services)
watch(times, options => {
  if (!options.includes(props.draft.service_time)) props.draft.service_time = options[0] ?? ''
}, { immediate: true })
</script>
<template>
  <div class="inputs">
    <label>Date<input v-model="draft.booking_date" type="date" :min="restaurantToday()" required /></label>
    <label>Service<select v-model="draft.service_time" required>
      <option v-if="!times.length" value="">Aucun service disponible</option>
      <option v-for="time in times" :key="time">{{ time }}</option>
    </select></label>
    <label>Couverts<input v-model.number="draft.party_size" type="number" min="1" :max="customer ? 20 : 30" required /></label>
    <label>Nom<input v-model.trim="draft.customer_name" minlength="2" maxlength="120" required /></label>
    <label>E-mail{{ customer ? '' : ' (facultatif)' }}<input v-model.trim="draft.customer_email" type="email" :required="customer" /></label>
    <label>Téléphone (facultatif)<input v-model.trim="draft.customer_phone" type="tel" maxlength="30" /></label>
    <label>Remarques (facultatif)<textarea v-model.trim="draft.notes" maxlength="1000"></textarea></label>
  </div>
</template>
<style scoped>
.inputs { display:grid; grid-template-columns:minmax(0,1fr); gap:12px }
input,select,textarea { display:block; width:100%; min-width:0; min-height:var(--control-height); margin-top:4px; padding:9px; font-size:16px; background:white; border:1px solid #abb8b0; border-radius:8px }
</style>
