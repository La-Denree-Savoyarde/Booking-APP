<script setup lang="ts">
import StaffButton from './StaffButton.vue'
import StaffDialog from './StaffDialog.vue'
import { computed, ref, onDeactivated, onBeforeUnmount, watch } from 'vue'
import BookingFeedback from '../../../../packages/shared/BookingFeedback.vue'
import { possibleDuplicates } from '../bookingSearch'
import BookingFields from './BookingFields.vue'
import {
  bookingError,
  newBooking,
  reservationsApi,
  bookableTimes,
  type Booking,
  type Input,
} from '../reservations'
import { canDecide, statusLabels, type BookingDecision } from '../reservationSummary'
import { UnconfirmedWrite, type PublicSchedule } from '../bookingApi'

const props = defineProps<{
  readOnly: boolean
  schedule?: PublicSchedule
  now?: Date
  reservations: Booking[]
}>()
const emit = defineEmits<{ save: [Booking]; review: [date: string] }>()
const dialog = ref<InstanceType<typeof StaffDialog>>()
const current = ref<Booking>()
// A service refresh can change the status while the dialog is still open.
watch(
  () => props.reservations,
  (rows) => {
    if (!current.value) return
    const latest = rows.find((row) => row.id === current.value?.id)
    if (latest) current.value = latest
    else dialog.value?.close()
  },
  { flush: 'sync' },
)
const draft = ref(newBooking(''))
const times = computed(
  () => props.schedule && bookableTimes(props.schedule, draft.value.booking_date, props.now),
)
watch(
  [draft, () => draft.value.booking_date, times],
  ([booking, date, options], [previous, oldDate, oldOptions]) => {
    if (options?.includes(booking.service_time)) return
    // Never silently change an expired selection while the staff member is typing.
    const initial = booking !== previous || date !== oldDate || !oldOptions
    booking.service_time = initial ? (options?.[0] ?? '') : ''
  },
)
const busy = ref(false)
const action = ref<BookingDecision>()
const error = ref('')
let unconfirmed = false
const uncertain = ref<Input>()
const matches = ref<Booking[]>()
const checking = ref(false)
let verification: AbortController | undefined
function resetCheck() {
  verification?.abort()
  uncertain.value = undefined
  matches.value = undefined
}
onBeforeUnmount(resetCheck)
async function checkDay() {
  const sent = uncertain.value
  if (!sent || checking.value || props.readOnly) return
  verification = new AbortController()
  const { signal } = verification
  checking.value = true
  matches.value = undefined
  try {
    const { bookings } = await reservationsApi.list(sent.booking_date, signal)
    if (!signal.aborted) matches.value = possibleDuplicates(bookings ?? [], sent)
  } catch {
    // A failed read cannot rule out a duplicate. Leave the draft and the retry action intact.
  } finally {
    checking.value = false
  }
}
function reviewDay() {
  if (!uncertain.value) return
  emit('review', uncertain.value.booking_date)
  dialog.value?.close()
}
function open(value: Booking | string, time = '12:00') {
  resetCheck()
  unconfirmed = false
  current.value = typeof value === 'string' ? undefined : value
  if (typeof value === 'string') draft.value = { ...newBooking(value), service_time: time }
  error.value = ''
  dialog.value?.showModal()
}
async function save(status: BookingDecision = 'confirmed') {
  if (
    props.readOnly ||
    busy.value ||
    checking.value ||
    (current.value && !canDecide(current.value.status, status))
  )
    return
  if (
    !current.value &&
    !bookableTimes(props.schedule, draft.value.booking_date).includes(draft.value.service_time)
  ) {
    error.value = 'Choisissez un service disponible.'
    return
  }
  if (status === 'cancelled' && !window.confirm('Annuler cette réservation ?')) return
  if (uncertain.value) {
    await checkDay()
    if (!matches.value || props.readOnly) return
    if (
      !window.confirm(
        matches.value.length
          ? 'Une réservation similaire existe déjà. Créer malgré tout une autre réservation ?'
          : 'Aucune réservation similaire trouvée. Renvoyer la demande ?',
      )
    )
      return
  } else if (
    unconfirmed &&
    !window.confirm('Avez-vous vérifié la réservation avant de renvoyer la demande ?')
  )
    return
  const existing = current.value
  const sent = { ...draft.value }
  busy.value = true
  action.value = status
  error.value = ''
  try {
    const result = existing
      ? await reservationsApi.update(existing.id, status)
      : await reservationsApi.create(sent)
    emit('save', result)
    dialog.value?.close()
  } catch (cause) {
    error.value = bookingError(cause)
    if (cause instanceof UnconfirmedWrite) {
      unconfirmed = true
      if (!existing) {
        uncertain.value = sent
        await checkDay()
      }
    }
  } finally {
    busy.value = false
    action.value = undefined
  }
}
onDeactivated(() => dialog.value?.close())
defineExpose({ open })
</script>
<template>
  <StaffDialog
    ref="dialog"
    title-id="reservation-title"
    :title="current ? current.customer_name : 'Nouvelle réservation'"
    :busy="busy && !checking"
    @close="resetCheck"
  >
    <template v-if="current">
      <strong
        >{{ statusLabels[current.status] }} ·
        {{ current.source === 'website' ? 'Site' : 'Téléphone' }}</strong
      >
      <p>{{ current.booking_date }} à {{ current.service_time }} · {{ current.party_size }} pers.</p>
      <p>{{ current.table_label || 'Sans table' }}</p>
      <p v-if="current.customer_phone">
        <a :href="'tel:' + current.customer_phone">Appeler · {{ current.customer_phone }}</a>
      </p>
      <p>{{ current.customer_email }}</p>
      <p>{{ current.notes }}</p>
      <template v-if="!readOnly">
        <StaffButton
          v-if="canDecide(current.status, 'confirmed')"
          variant="primary"
          wide
          :busy="busy"
          @click="save()"
          ><BookingFeedback v-if="action === 'confirmed'" busy />{{
            action === 'confirmed' ? 'Confirmation…' : 'Confirmer'
          }}</StaffButton
        >
        <StaffButton
          v-if="canDecide(current.status, 'cancelled')"
          variant="danger"
          wide
          :busy="busy"
          @click="save('cancelled')"
          ><BookingFeedback v-if="action === 'cancelled'" busy />Annuler la réservation</StaffButton
        >
      </template>
    </template>
    <form v-else @submit.prevent="save()">
      <fieldset :disabled="busy || checking || readOnly">
        <BookingFields :draft="draft" :times="times" />
      </fieldset>
      <section v-if="uncertain" class="verification" role="status">
        <strong
          >{{ uncertain.customer_name }} · {{ uncertain.booking_date }} à {{ uncertain.service_time }}</strong
        >
        <p v-if="checking">Vérification de la journée…</p>
        <template v-else-if="matches">
          <p v-if="!matches.length">Aucune réservation similaire trouvée.</p>
          <template v-else>
            <p>Doublon possible. Vérifiez avant de renvoyer.</p>
            <p v-for="row in matches" :key="row.id">
              {{ row.customer_name }} · {{ row.party_size }} pers. · {{ statusLabels[row.status] }}
            </p>
            <StaffButton wide @click="reviewDay">Voir la journée et fermer la saisie</StaffButton>
          </template>
        </template>
        <p v-else>Vérification impossible. Votre saisie est conservée dans cette fenêtre.</p>
        <StaffButton v-if="!checking" wide :disabled="readOnly" @click="checkDay"
          >Vérifier de nouveau</StaffButton
        >
      </section>
      <StaffButton
        type="submit"
        variant="primary"
        wide
        :busy="busy || checking"
        :disabled="
          readOnly || (!!uncertain && !matches) || !draft.service_time || draft.customer_name.length < 2
        "
        ><BookingFeedback v-if="busy || checking" busy />{{
          checking
            ? 'Vérification…'
            : busy
              ? 'Enregistrement…'
              : uncertain
                ? 'Vérifier avant de renvoyer'
                : 'Ajouter et confirmer'
        }}</StaffButton
      >
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
  </StaffDialog>
</template>
<style scoped>
fieldset {
  border: 0;
  min-width: 0;
  margin: 0;
  padding: 0;
}
.verification {
  background: var(--amber);
  padding: 0.75rem;
  margin-top: 0.75rem;
  border-radius: var(--control-radius);
}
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
dialog::backdrop {
  background: #071f1ac0;
}
dialog a {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-height);
  color: var(--pine);
}
</style>
