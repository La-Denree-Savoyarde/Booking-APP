<script setup lang="ts">
import StaffButton from './StaffButton.vue'
import StaffDialog from './StaffDialog.vue'
import { ref, onDeactivated } from 'vue'
import BookingFields from './BookingFields.vue'
import { bookingError, newBooking, reservationsApi, type Booking, type Status } from '../reservations'
import { statusLabels } from '../reservationSummary'
import { UnconfirmedWrite, type PublicSchedule } from '../bookingApi'

const props = defineProps<{ readOnly: boolean; schedule?: PublicSchedule }>()
const emit = defineEmits<{ save: [Booking] }>()
const dialog = ref<InstanceType<typeof StaffDialog>>()
const current = ref<Booking>()
const draft = ref(newBooking(''))
const busy = ref(false)
const error = ref('')
let unconfirmed = false
function open(value: Booking | string, time = '12:00') {
  unconfirmed = false
  current.value = typeof value === 'string' ? undefined : value
  if (typeof value === 'string') draft.value = { ...newBooking(value), service_time: time }
  error.value = ''
  dialog.value?.showModal()
}
async function save(status: Status = 'confirmed') {
  if (props.readOnly || busy.value) return
  if (status === 'cancelled' && !window.confirm('Annuler cette réservation ?')) return
  if (unconfirmed && !window.confirm('Avez-vous vérifié la réservation avant de renvoyer la demande ?')) return
  busy.value = true
  error.value = ''
  try {
    const result = current.value ? await reservationsApi.update(current.value.id, status) : await reservationsApi.create(draft.value)
    emit('save', result)
    dialog.value?.close()
  } catch (cause) {
    if (cause instanceof UnconfirmedWrite) unconfirmed = true
    error.value = bookingError(cause)
  }
  finally { busy.value = false }
}
onDeactivated(() => dialog.value?.close())
defineExpose({ open })
</script>
<template>
  <StaffDialog ref="dialog" title-id="reservation-title" :title="current ? current.customer_name : 'Nouvelle réservation'" :busy="busy">
    <template v-if="current">
      <strong>{{ statusLabels[current.status] }} · {{ current.source === 'website' ? 'Site' : 'Téléphone' }}</strong>
      <p>{{ current.booking_date }} à {{ current.service_time }} · {{ current.party_size }} pers.</p>
      <p>{{ current.table_label || 'Sans table' }}</p>
      <p v-if="current.customer_phone"><a :href="'tel:' + current.customer_phone">Appeler · {{ current.customer_phone }}</a></p>
      <p>{{ current.customer_email }}</p>
      <p>{{ current.notes }}</p>
      <template v-if="!readOnly && current.status !== 'cancelled'">
        <StaffButton v-if="current.status === 'pending'" variant="primary" wide :busy="busy" @click="save()">Confirmer</StaffButton>
        <StaffButton variant="danger" wide :busy="busy" @click="save('cancelled')">Annuler la réservation</StaffButton>
      </template>
    </template>
    <form v-else-if="!readOnly" @submit.prevent="save()">
      <BookingFields :draft="draft" :schedule="schedule" />
      <StaffButton type="submit" variant="primary" wide :busy="busy" :disabled="!draft.service_time || draft.customer_name.length < 2">Ajouter et confirmer</StaffButton>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
  </StaffDialog>
</template>
<style scoped>
dialog {
  width: min(calc(100% - 24px), 400px);
  border: 0;
  border-radius: 22px;
  padding: 20px;
  overflow: auto;
  overflow-wrap: anywhere;
  background: var(--paper);
  color: var(--ink);
}
dialog::backdrop { background: #071f1ac0; }
dialog a { display: inline-flex; align-items: center; min-height: var(--control-height); color: var(--pine); }
</style>
