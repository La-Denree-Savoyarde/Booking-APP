<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { phone } from '../contact'
import { availability, season } from '../availability'
import GuestCount from '../components/GuestCount.vue'
import BookingDate from '../components/BookingDate.vue'
import BookingTime from '../components/BookingTime.vue'
import BookingContact from '../components/BookingContact.vue'
import BookingReceiptView from '../components/BookingReceipt.vue'
import { dateLabel, timeLabel, guestLabel } from '../bookingLabels'
import { transition } from '../../../../packages/shared/transition'
import { useRoute } from 'vue-router'
import { ApiError, UnconfirmedWrite, getSchedule, type PublicSchedule } from '../../../../packages/shared/api'
import LanguageButton from '../components/LanguageButton.vue'
import SiteLegalLinks from '../components/SiteLegalLinks.vue'
import { english, t, pathFor } from '../publicLanguage'
import { bookingCopy } from '../seo'
import type { BookingReceipt } from '../bookingCalendar'
import ReservationTurnstile from '../components/ReservationTurnstile.vue'
import { monthStart, restaurantToday } from '../../../../packages/shared/dates'
import { bookingError, newBooking, reservationsApi } from '../reservations'

const route = useRoute()
const cancellation = computed(() => String(route.params.token || ''))
const bookingText = computed(() => bookingCopy[english.value ? 'en' : 'fr'])
const draft = ref(newBooking(restaurantToday()))
const widget = ref<InstanceType<typeof ReservationTurnstile>>()
const token = ref('')
const busy = ref(false)
let unconfirmed = false
const error = ref('')
const success = ref('')
const receipt = ref<BookingReceipt>()
const step = ref(1)
const schedule = ref<PublicSchedule>()
const scheduleFailed = ref(false)
const stepTitle = ref<HTMLElement>()
const calendarMonth = ref(monthStart(restaurantToday()))
const titles = computed(() => [
  t('Vous êtes combien ?', 'How many guests?'),
  t('Quel jour ?', 'Which day?'),
  t('À quelle heure ?', 'What time?'),
  t('Vos coordonnées', 'Your details'),
])
let pending: AbortController | undefined
const now = ref(new Date())
async function fetchHours() {
  pending?.abort()
  const controller = new AbortController()
  pending = controller
  scheduleFailed.value = false
  try {
    const data = await getSchedule(controller.signal)
    if (controller.signal.aborted) return
    now.value = new Date()
    schedule.value = data
    const first = dates.value.first
    if (first && calendarMonth.value < monthStart(first)) calendarMonth.value = monthStart(first)
  } catch {
    if (!controller.signal.aborted) scheduleFailed.value = true
  }
}
function retryHours() {
  if (scheduleFailed.value) void fetchHours()
}
function refreshClock() {
  if (!document.hidden) now.value = new Date()
}
onMounted(() => {
  if (cancellation.value) return
  void fetchHours()
  window.addEventListener('online', retryHours)
  document.addEventListener('visibilitychange', refreshClock)
})
onUnmounted(() => {
  pending?.abort()
  window.removeEventListener('online', retryHours)
  document.removeEventListener('visibilitychange', refreshClock)
})
const dates = computed(() => availability(schedule.value, now.value))
const servicesFor = (date: string) => dates.value.times(date)
const invalid = ref({ name: false, email: false })
function changeStep(n: number) {
  transition(() => {
    step.value = n
  })
}
const times = computed(() => servicesFor(draft.value.booking_date))
function editStep(value: number) {
  if (busy.value) return
  token.value = ''
  error.value = ''
  changeStep(value)
}
function selectDate(date: string) {
  draft.value.booking_date = date
  const available = servicesFor(date)
  if (!available.includes(draft.value.service_time)) draft.value.service_time = available[0] ?? ''
  error.value = ''
  changeStep(3)
}
function requireCurrentTime() {
  now.value = new Date()
  if (times.value.includes(draft.value.service_time)) return true
  draft.value.service_time = ''
  token.value = ''
  step.value = times.value.length ? 3 : 2
  error.value = t(
    'Ce service est passé. Choisissez une autre date ou heure.',
    'This service has passed. Choose another date or time.',
  )
  return false
}
watch(times, (available) => {
  if (busy.value || receipt.value || step.value < 3 || !draft.value.service_time) return
  if (!available.includes(draft.value.service_time)) requireCurrentTime()
})
watch(
  () => draft.value.service_time,
  (time) => {
    if (time && step.value === 3) error.value = ''
  },
)
watch(step, () => stepTitle.value?.focus(), { flush: 'post' })
function advance() {
  if (step.value === 3 && !requireCurrentTime()) return
  if (!cancellation.value && step.value < 4) {
    changeStep(step.value + 1)
    return
  }
  void submit()
}
async function submit() {
  if (busy.value || success.value || receipt.value) return
  const cancel = cancellation.value
  if (!cancel && (!token.value || draft.value.customer_name.length < 2)) return
  if (!cancel && !requireCurrentTime()) return
  if (
    unconfirmed &&
    !window.confirm(
      t(
        'La demande précédente a peut-être été enregistrée. Avez-vous vérifié avant de la renvoyer ?',
        'Your previous request may have been saved. Have you checked before resending?',
      ),
    )
  )
    return
  busy.value = true
  error.value = ''
  try {
    if (cancel) {
      await reservationsApi.cancel(cancel)
      success.value = t('Votre réservation a été annulée.', 'Your booking has been cancelled.')
    } else {
      const submitted = { ...draft.value }
      const result = await reservationsApi.reserve(submitted, token.value)
      receipt.value = {
        id: result.id,
        confirmed: result.status === 'confirmed',
        date: submitted.booking_date,
        time: submitted.service_time,
        guests: submitted.party_size,
      }
      draft.value = newBooking(restaurantToday())
    }
  } catch (cause) {
    const unavailable =
      !cancel &&
      cause instanceof ApiError &&
      (cause.status === 409 || /closed|past|fully booked/i.test(cause.detail))
    error.value = bookingError(cause)
    if (english.value) {
      if (cause instanceof ApiError && /captcha/.test(cause.detail))
        error.value = 'The security check failed. Please try again.'
      else if (unavailable) {
        error.value = 'This sitting is unavailable. Please choose another date or time.'
      } else error.value = 'Your request could not be processed. Please try again.'
    }
    if (cause instanceof UnconfirmedWrite) {
      unconfirmed = true
      error.value = t(
        'Envoi non confirmé. Vérifiez vos e-mails ou appelez le restaurant avant de réessayer.',
        'Request not confirmed. Check your emails or call the restaurant before retrying.',
      )
    }
    if (cancel && cause instanceof ApiError && [400, 404, 410].includes(cause.status)) {
      error.value = t(
        'Ce lien est expiré ou a déjà été utilisé. Appelez-nous pour vérifier votre réservation.',
        'This link has expired or has already been used. Call us to check your booking.',
      )
    }
    if (unavailable) {
      step.value = 2
      token.value = ''
      void fetchHours()
    }
    if (!cancel) widget.value?.reset()
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <div class="paper">
    <div class="public-booking">
      <header><RouterLink :to="pathFor('home')">La Denrée Savoyarde</RouterLink><LanguageButton /></header>
      <main>
        <h1 v-if="!receipt">
          {{ cancellation ? t('Annuler ma réservation', 'Cancel my booking') : bookingText.heading }}
        </h1>
        <template
          v-if="!cancellation && !receipt && step === 1 && !scheduleFailed && (!schedule || dates.first)"
        >
          <p>{{ bookingText.intro }}</p>
          <p>{{ bookingText.confirmation }}</p>
          <p>{{ bookingText.conditions }}</p>
        </template>
        <BookingReceiptView v-if="receipt" :receipt="receipt" />
        <p v-else-if="success" role="status">
          {{ success }}
          <RouterLink :to="pathFor('home')">{{ t('Retour à l’accueil', 'Back home') }}</RouterLink>
        </p>
        <section v-else-if="!cancellation && (scheduleFailed || (schedule && !dates.first))">
          <p v-if="scheduleFailed" role="alert">
            {{
              t(
                'Les horaires sont momentanément indisponibles.',
                'Opening hours are temporarily unavailable.',
              )
            }}
          </p>
          <p v-else role="status">
            {{
              dates.closed
                ? t('Fermeture exceptionnelle.', 'Exceptional closure.')
                : !schedule?.weekly_hours?.length
                  ? season(dates.today)
                  : t('Aucun créneau en ligne pour le moment.', 'No online sittings available at the moment.')
            }}
          </p>
          <p>
            <a :href="phone.href"
              >{{ t('Appelez-nous au ', 'Call us on ')
              }}{{ english ? phone.international : phone.national }}</a
            >
          </p>
          <div class="availability-actions">
            <button v-if="scheduleFailed" type="button" @click="fetchHours">
              {{ t('Réessayer', 'Retry') }}
            </button>
            <RouterLink :to="pathFor('dishes')">{{ t('Consulter la carte', 'Browse the menu') }}</RouterLink>
          </div>
        </section>
        <form v-else :aria-busy="busy" @submit.prevent="advance">
          <p v-if="cancellation">
            {{ t('Confirmez-vous l’annulation de votre réservation ?', 'Cancel this booking?') }}
          </p>
          <template v-else>
            <p v-if="!schedule && step === 1" role="status">
              {{ t('Vérification des services…', 'Checking sittings…') }}
            </p>
            <p aria-live="polite">{{ t('Étape', 'Step') }} {{ step }} / 4</p>
            <div class="progress-track" aria-hidden="true">
              <i v-for="n in 4" :key="n" :class="{ filled: n <= step }"></i>
            </div>
            <div
              v-if="step > 1"
              class="booking-summary"
              role="group"
              :aria-label="t('Modifier mes choix', 'Edit my choices')"
            >
              <button type="button" :disabled="busy" @click="editStep(1)">
                {{ guestLabel(draft.party_size) }}
              </button>
              <button v-if="step > 2" type="button" :disabled="busy" @click="editStep(2)">
                {{ dateLabel(draft.booking_date, { weekday: 'short', day: 'numeric', month: 'short' }) }}
              </button>
              <button v-if="step > 3" type="button" :disabled="busy" @click="editStep(3)">
                {{ timeLabel(draft.service_time) }}
              </button>
            </div>
            <h2 ref="stepTitle" tabindex="-1">{{ titles[step - 1] }}</h2>
            <GuestCount v-if="step === 1" v-model="draft.party_size" />
            <template v-if="step === 2">
              <p v-if="!schedule" role="status">
                {{ t('Chargement des horaires…', 'Loading opening hours…') }}
              </p>
              <BookingDate
                v-else
                v-model:month="calendarMonth"
                :selected="draft.booking_date"
                :services-for="servicesFor"
                @select="selectDate"
              />
            </template>
            <BookingTime v-if="step === 3" v-model="draft.service_time" :times="times" />
            <template v-if="step === 4">
              <BookingContact
                v-model:name="draft.customer_name"
                v-model:email="draft.customer_email"
                v-model:telephone="draft.customer_phone"
                v-model:invalid="invalid" />
              <ReservationTurnstile ref="widget" v-model="token" /></template
          ></template>
          <p v-if="error" role="alert">
            {{ error }} <a v-if="cancellation" :href="phone.href">{{ phone.international }}</a>
          </p>
          <RouterLink v-if="cancellation" :to="pathFor('home')">{{
            t('Garder ma réservation', 'Keep my booking')
          }}</RouterLink>
          <button
            v-if="cancellation || step !== 2"
            :disabled="
              busy ||
              (!cancellation &&
                (!schedule || (step === 3 && !times.includes(draft.service_time)) || (step === 4 && !token)))
            "
          >
            {{
              busy
                ? t('Envoi…', 'Sending…')
                : cancellation
                  ? t('Confirmer l’annulation', 'Confirm cancellation')
                  : step === 4
                    ? t('Envoyer ma demande', 'Send booking request')
                    : t('Continuer', 'Continue')
            }}
          </button>
          <button
            v-if="step > 1 && !cancellation"
            type="button"
            class="back"
            :disabled="busy"
            @click="editStep(step - 1)"
          >
            {{ t('Retour', 'Back') }}
          </button>
        </form>
      </main>
      <footer><SiteLegalLinks /></footer>
    </div>
  </div>
</template>
<style scoped>
.paper {
  --background: #faf2e4;
  --color: #35261e;
  padding: var(--safe-top) var(--safe-right) var(--safe-bottom) var(--safe-left);
  color: var(--color);
  background: var(--background);
  min-height: 100svh;
}
.public-booking {
  max-width: 32rem;
  margin: auto;
  padding: 1.4rem 1rem 4rem;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
header a {
  text-decoration: none;
  font:
    bold 1.3rem Georgia,
    serif;
  color: inherit;
}
:deep(h1) {
  font:
    clamp(2rem, 8vw, 2.8rem) Georgia,
    serif;
  color: #98262b;
}
h2 {
  margin: 0;
  font:
    1.9rem Georgia,
    serif;
}
footer {
  margin-top: 2rem;
}
:deep(a) {
  color: #8b201c;
  text-decoration: underline;
}
:deep(:where(a, button, input, h2):focus-visible) {
  outline: 2px solid #35261e;
  outline-offset: 3px;
}
form,
form :deep(fieldset) {
  display: grid;
  gap: 1rem;
}
form > :deep(*) {
  min-width: 0;
}
form :deep(fieldset) {
  padding: 1rem;
  border: 1px solid #bea995;
}
:deep(button) {
  padding: 0.85rem 1.2rem;
  border-radius: 0.45rem;
  background: #98262b;
  color: white;
  font-weight: 650;
}
:deep(button:disabled) {
  opacity: 0.55;
}
.back {
  background: transparent;
  color: #98262b;
}
.availability-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
}
.availability-actions a,
form > a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
}
form > a {
  justify-self: center;
}
.booking-summary {
  display: flex;
  gap: 0.4rem;
  flex-wrap: wrap;
}
.booking-summary button {
  min-height: 44px;
  color: #79231e;
  background: transparent;
  border: 0;
  padding-inline: 0.25rem;
  text-decoration: underline;
  text-underline-offset: 0.25rem;
}
:deep([role='alert']) {
  color: #98262b;
}
.progress-track {
  display: flex;
  gap: 0.35rem;
}
.progress-track i {
  flex: 1;
  height: 0.25rem;
  border-radius: 1rem;
  background: #ddcbb5;
}
.progress-track .filled {
  background: #912521;
}
</style>
