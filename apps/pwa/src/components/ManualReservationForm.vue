<script setup lang="ts">
import { ref, onDeactivated } from 'vue'
import BookingFields from './BookingFields.vue'
import { bookingError, newBooking, reservationsApi, type Booking, type Status } from '../reservations'
import { statusLabels } from '../reservationDemo'
import type { PublicSchedule } from '../bookingApi'

const props = defineProps<{ readOnly: boolean; schedule?: PublicSchedule }>()
const emit = defineEmits<{ save: [Booking] }>()
const dialog = ref<HTMLDialogElement>()
const current = ref<Booking>()
const draft = ref(newBooking(''))
const busy = ref(false)
const error = ref('')
function open(value: Booking | string, time = '12:00') {
  current.value = typeof value === 'string' ? undefined : value
  if (typeof value === 'string') draft.value = { ...newBooking(value), service_time: time }
  error.value = ''
  dialog.value?.showModal()
}
async function save(status: Status = 'confirmed') {
  if (props.readOnly || busy.value) return
  if (status === 'cancelled' && !window.confirm('Annuler cette réservation ?')) return
  busy.value = true
  error.value = ''
  try {
    const result = current.value ? await reservationsApi.update(current.value.id, status) : await reservationsApi.create(draft.value)
    emit('save', result)
    dialog.value?.close()
  } catch (cause) { error.value = bookingError(cause) }
  finally { busy.value = false }
}
onDeactivated(() => dialog.value?.close())
defineExpose({ open })
</script>
<template>
  <dialog ref="dialog" aria-labelledby="reservation-title" @cancel="busy && $event.preventDefault()">
    <header class="bar">
      <h2 id="reservation-title">{{ current ? current.customer_name : 'Nouvelle réservation' }}</h2>
      <button :disabled="busy" @click="dialog?.close()">Fermer</button>
    </header>
    <template v-if="current">
      <strong>{{ statusLabels[current.status] }} · {{ current.source === 'website' ? 'Site' : 'Téléphone' }}</strong>
      <p>{{ current.booking_date }} à {{ current.service_time }} · {{ current.party_size }} pers.</p>
      <p>{{ current.table_label || 'Sans table' }}</p>
      <p v-if="current.customer_phone"><a :href="'tel:' + current.customer_phone">Appeler · {{ current.customer_phone }}</a></p>
      <p>{{ current.customer_email }}</p>
      <p>{{ current.notes }}</p>
      <template v-if="!readOnly && current.status !== 'cancelled'">
        <button v-if="current.status === 'pending'" class="wide primary" :disabled="busy" @click="save()">Confirmer</button>
        <button class="wide danger" :disabled="busy" @click="save('cancelled')">Annuler la réservation</button>
      </template>
    </template>
    <form v-else-if="!readOnly" @submit.prevent="save()">
      <BookingFields :draft="draft" :schedule="schedule" />
      <button class="wide primary" :disabled="busy || !draft.service_time || draft.customer_name.length < 2">Ajouter et confirmer</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
  </dialog>
</template>
<style scoped>
dialog {
  width: min(calc(100% - 24px), 400px);
  max-height: 90dvh;
  border: 0;
  border-radius: 22px;
  padding: 20px;
  overflow: auto;
  overflow-wrap: anywhere;
  background: var(--paper);
  color: var(--ink);
}
dialog::backdrop { background: #071f1ac0; }
.bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
small { display: block; color: var(--soft); }
label { display: block; margin-block: 12px; font-weight: 550; }
:where(button, input, select) {
  min-height: 44px;
  min-width: 0;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper);
  color: inherit;
  font: inherit;
}
button { display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
.flat { border: 0; padding: 8px; min-width: 44px; }
.fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.fields label { margin-block: 0; }
input, select { display: block; width: 100%; margin-top: 4px; font-size: 16px; font-weight: 400; }
.wide { width: 100%; margin-top: 8px; font-weight: 550; }
.primary { background: var(--pine); color: white; border-color: transparent; }
.danger { color: #a13628; }
dialog a { display: inline-flex; align-items: center; min-height: 44px; color: var(--pine); }
.profile div { display: grid; gap: 2px; margin-block: 10px; }
.profile dt { color: var(--soft); font-size: 13px; }
.profile dd { margin: 0; }
</style>
