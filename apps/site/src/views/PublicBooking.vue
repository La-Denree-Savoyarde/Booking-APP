<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { directions, phone, visitingAddress as location } from '../contact'
import { availability, season } from '../availability'
import { calendarKeys } from '../../../../packages/shared/calendarKeys'
import { transition } from '../../../../packages/shared/transition'
import { useRoute } from 'vue-router'
import { ApiError, getSchedule, type PublicSchedule } from '../../../../packages/shared/api'
import LanguageButton from '../components/LanguageButton.vue'
import SiteLegalLinks from '../components/SiteLegalLinks.vue'
import { english, t, pathFor } from '../publicLanguage'
import { bookingCopy } from '../seo'
import { calendarFile, type BookingReceipt } from '../bookingCalendar'
import ReservationTurnstile from '../components/ReservationTurnstile.vue'
import { monthStart, restaurantToday, shiftDay, shiftMonth, weekday } from '../../../../packages/shared/dates'
import { bookingError, newBooking, reservationsApi } from '../reservations'

const route = useRoute()
const cancellation = computed(() => String(route.params.token || ''))
const bookingText = computed(() => bookingCopy[english.value ? 'en' : 'fr'])
const draft = ref(newBooking(restaurantToday()))
const widget = ref<InstanceType<typeof ReservationTurnstile>>()
const token = ref('')
const busy = ref(false)
const error = ref('')
const success = ref('')
const receipt = ref<BookingReceipt>()
const receiptHeading = ref<HTMLElement>()
const nativeShare = ref(typeof navigator !== 'undefined' && typeof navigator.share === 'function')
const copyState = ref<'idle' | 'copied' | 'manual'>('idle')
const shareText = computed(() => receipt.value?.confirmed ? [
  'La Denrée Savoyarde', dateLabel(receipt.value.date) + ' · ' + timeLabel(receipt.value.time) + ' (Yvoire)',
  location, directions,
].join('\n') : '')
async function shareDetails() {
  if (!shareText.value) return
  if (nativeShare.value) {
    try { await navigator.share({ text: shareText.value }); return }
    catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
      nativeShare.value = false
    }
  }
  try { await navigator.clipboard.writeText(shareText.value); copyState.value = 'copied' }
  catch { copyState.value = 'manual' }
}
const calendarHref = computed(() => receipt.value?.confirmed
  ? 'data:text/calendar;charset=utf-8,' + encodeURIComponent(calendarFile(receipt.value, location))
  : undefined)
watch(receipt, () => receiptHeading.value?.focus(), { flush: 'post' })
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
  }
  catch { if (!controller.signal.aborted) scheduleFailed.value = true }
}
function retryHours() { if (scheduleFailed.value) void fetchHours() }
function refreshClock() { if (!document.hidden) now.value = new Date() }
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
  transition(() => { step.value = n })
}
const times = computed(() => servicesFor(draft.value.booking_date))
const mealGroups = computed(() => [
  { label: t('Midi', 'Lunch'), times: times.value.filter(time => time < '17:00') },
  { label: t('Soir', 'Dinner'), times: times.value.filter(time => time >= '17:00') },
].filter(group => group.times.length))
function timeLabel(time: string) {
  return english.value ? time : time.replace(/:00$/, ' h').replace(':', ' h ')
}
const calendarDays = computed(() => {
  const month = calendarMonth.value
  const count = Number(shiftDay(shiftMonth(month, 1), -1).slice(-2))
  return Array.from({ length: count }, (_, index) => {
    const date = shiftDay(month, index)
    return { date, number: index + 1, bookable: servicesFor(date).length > 0 }
  })
})
const weekdayLabels = computed(() => t('Lun Mar Mer Jeu Ven Sam Dim', 'Mon Tue Wed Thu Fri Sat Sun').split(' '))
function dateLabel(date: string, options: Intl.DateTimeFormatOptions = { dateStyle: 'full' }) {
  return new Intl.DateTimeFormat(t('fr', 'en'), { ...options, timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'))
}
function moveMonth(offset: number) {
  calendarMonth.value = shiftMonth(calendarMonth.value, offset)
}
function editStep(value: number) {
  if (busy.value) return
  token.value = ''
  error.value = ''
  changeStep(value)
}
function guestLabel(count: number) {
  return count + ' ' + (count === 1 ? t('personne', 'guest') : t('personnes', 'guests'))
}
function selectDate(date: string) {
  draft.value.booking_date = date
  error.value = ''
  changeStep(3)
}
watch(times, value => { if (!value.some(time => time === draft.value.service_time)) draft.value.service_time = value[0] ?? '' })
watch(step, () => stepTitle.value?.focus(), { flush: 'post' })
function advance() {
  if (!cancellation.value && step.value < 4) { changeStep(step.value + 1); return }
  void submit()
}
async function submit() {
  if (busy.value || success.value || receipt.value) return
  const cancel = cancellation.value
  if (!cancel && (!token.value || draft.value.customer_name.length < 2)) return
  if (!cancel && !availability(schedule.value).times(draft.value.booking_date).some(time => time === draft.value.service_time)) {
    now.value = new Date()
    step.value = 2
    error.value = t('Ce service est passé. Choisissez une autre date ou heure.', 'This service has passed. Choose another date or time.')
    return
  }
  busy.value = true
  error.value = ''
  try {
    if (cancel) {
      await reservationsApi.cancel(cancel)
      success.value = t('Votre réservation a été annulée.', 'Your booking has been cancelled.')
    } else {
      const submitted = { ...draft.value }
      const result = await reservationsApi.reserve(submitted, token.value)
      receipt.value = { id: result.id, confirmed: result.status === 'confirmed',
        date: submitted.booking_date, time: submitted.service_time, guests: submitted.party_size }
      draft.value = newBooking(restaurantToday())
    }
  } catch (cause) {
    const unavailable = !cancel && cause instanceof ApiError &&
      (cause.status === 409 || /closed|past|fully booked/i.test(cause.detail))
    error.value = bookingError(cause)
    if (english.value) {
      if (cause instanceof ApiError && /captcha/.test(cause.detail)) error.value = 'The security check failed. Please try again.'
      else if (unavailable) {
        error.value = 'This sitting is unavailable. Please choose another date or time.'
      } else error.value = 'Your request could not be processed. Please try again.'
    }
    if (cancel && cause instanceof ApiError && [400,404,410].includes(cause.status)) {
      error.value = t('Ce lien est expiré ou a déjà été utilisé. Appelez-nous pour vérifier votre réservation.', 'This link has expired or has already been used. Call us to check your booking.')
    }
    if (unavailable) {
      step.value = 2
      token.value = ''
      void fetchHours()
    }
    if (!cancel) widget.value?.reset()
  } finally { busy.value = false }
}
</script>
<template>
<div class="paper"><div class="public-booking">
<header><RouterLink :to="pathFor('home')">La Denrée Savoyarde</RouterLink><LanguageButton /></header>
<main>
<h1 v-if="!receipt">{{ cancellation ? t('Annuler ma réservation','Cancel my booking') : bookingText.heading }}</h1>
<template v-if="!cancellation && !receipt && step === 1 && !scheduleFailed && (!schedule || dates.first)">
  <p>{{ bookingText.intro }}</p>
  <p>{{ bookingText.confirmation }}</p>
  <p>{{ bookingText.conditions }}</p>
</template>
<section v-if="receipt" class="receipt">
  <p class="receipt-brand">La Denrée Savoyarde · Yvoire</p>
  <h1 ref="receiptHeading" tabindex="-1">{{ receipt.confirmed ? t('Table confirmée','Table confirmed') : t('Demande reçue','Request received') }}</h1>
  <p>{{ receipt.confirmed ? t('Nous vous attendons au restaurant.', 'We look forward to seeing you.') :
    t('Le restaurant doit encore confirmer votre table.', 'The restaurant still needs to confirm your table.') }}</p>
  <div class="receipt-details">
    <strong>{{ dateLabel(receipt.date) }}</strong>
    <span>{{ timeLabel(receipt.time) }} · {{ guestLabel(receipt.guests) }}</span>
    <address>{{ location }}</address>
  </div>
  <div class="receipt-actions">
    <a v-if="calendarHref" :href="calendarHref" download="la-denree-savoyarde.ics">{{ t('Ajouter à mon calendrier', 'Add to my calendar') }}</a>
    <a :href="directions" target="_blank" rel="noopener noreferrer">{{ t('Itinéraire', 'Get directions') }}</a>
    <button v-if="receipt.confirmed" type="button" @click="shareDetails">{{ nativeShare ? t('Partager les détails','Share details') : t('Copier les détails','Copy details') }}</button>
  </div>
  <div v-if="receipt.confirmed">
    <p v-if="copyState === 'copied'" role="status">{{ t('Détails copiés.', 'Details copied.') }}</p>
    <label v-if="copyState === 'manual'">{{ t('Sélectionnez le texte à copier','Select the text to copy') }}
      <textarea readonly rows="5" :value="shareText" @focus="($event.target as HTMLTextAreaElement).select()"></textarea>
    </label>
  </div>
</section>
<p v-else-if="success" role="status">{{ success }} <RouterLink :to="pathFor('home')">{{ t('Retour à l’accueil','Back home') }}</RouterLink></p>
<section v-else-if="!cancellation && (scheduleFailed || (schedule && !dates.first))">
  <p v-if="scheduleFailed" role="alert">{{ t('Les horaires sont momentanément indisponibles.', 'Opening hours are temporarily unavailable.') }}</p>
  <p v-else role="status">{{ dates.closed ? t('Fermeture exceptionnelle.', 'Exceptional closure.') : !schedule?.weekly_hours?.length ? season(dates.today) : t('Aucun créneau en ligne pour le moment.', 'No online sittings available at the moment.') }}</p>
  <p><a :href="phone.href">{{ t('Appelez-nous au ', 'Call us on ') }}{{ english ? phone.international : phone.national }}</a></p>
  <button v-if="scheduleFailed" type="button" @click="fetchHours">{{ t('Réessayer', 'Retry') }}</button>
  <RouterLink :to="pathFor('dishes')">{{ t('Consulter la carte','Browse the menu') }}</RouterLink>
</section>
<form v-else :aria-busy="busy" @submit.prevent="advance">
<p v-if="cancellation">{{ t('Confirmez-vous l’annulation de votre réservation ?', 'Cancel this booking?') }}</p>
<template v-else>
<p v-if="!schedule && step === 1" role="status">{{ t('Vérification des services…', 'Checking sittings…') }}</p>
<p aria-live="polite">{{ t('Étape','Step') }} {{ step }} / 4</p>
<div class="progress-track" aria-hidden="true"><i v-for="n in 4" :key="n" :class="{ filled: n <= step }"></i></div>
<div v-if="step > 1" class="booking-summary" role="group" :aria-label="t('Modifier mes choix', 'Edit my choices')">
  <button type="button" :disabled="busy" @click="editStep(1)">{{ guestLabel(draft.party_size) }}</button>
  <button v-if="step > 2" type="button" :disabled="busy" @click="editStep(2)">{{ dateLabel(draft.booking_date, { weekday: 'short', day: 'numeric', month: 'short' }) }}</button>
  <button v-if="step > 3" type="button" :disabled="busy" @click="editStep(3)">{{ timeLabel(draft.service_time) }}</button>
</div>
<h2 ref="stepTitle" tabindex="-1">{{ titles[step - 1] }}</h2>
<div v-if="step === 1" class="guest-count">
  <button type="button" :disabled="draft.party_size <= 1" :aria-label="t('Retirer une personne','Remove one guest')" @click="draft.party_size--">−</button>
  <output aria-live="polite">{{ draft.party_size }} {{ t(draft.party_size === 1 ? 'personne' : 'personnes', draft.party_size === 1 ? 'guest' : 'guests') }}</output>
  <button type="button" :disabled="draft.party_size >= 20" :aria-label="t('Ajouter une personne','Add one guest')" @click="draft.party_size++">+</button>
</div>
<template v-if="step === 2">
<p v-if="!schedule" role="status">{{ t('Chargement des horaires…','Loading opening hours…') }}</p>
<template v-else>
  <div class="calendar-header">
    <button type="button" :aria-label="t('Mois précédent','Previous month')" :disabled="calendarMonth <= monthStart(restaurantToday())" @click="moveMonth(-1)">‹</button>
    <strong aria-live="polite">{{ dateLabel(calendarMonth, { month: 'long', year: 'numeric' }) }}</strong>
    <button type="button" :aria-label="t('Mois suivant','Next month')" @click="moveMonth(1)">›</button>
  </div>
  <div class="calendar-grid" @keydown="calendarKeys" role="group" :aria-label="t('Jours du mois','Days of the month')">
    <span v-for="label in weekdayLabels" :key="label" aria-hidden="true">{{ label }}</span>
    <span v-for="index in weekday(calendarMonth)" :key="'empty-' + index" aria-hidden="true"></span>
    <button v-for="day in calendarDays" data-day :key="day.date" type="button"
      :aria-label="dateLabel(day.date)" :aria-pressed="day.date === draft.booking_date && day.bookable"
      :disabled="!day.bookable" @click="selectDate(day.date)">{{ day.number }}</button>
  </div>
<p v-if="!calendarDays.some(day => day.bookable)" role="status">
  {{ t('Aucun service publié ce mois-ci. Pour vous renseigner, appelez le', 'No services are scheduled this month. For enquiries, call') }}
  <a :href="phone.href">{{ phone.international }}</a>.
</p>
</template></template>
<template v-if="step === 3">
  <fieldset v-for="group in mealGroups" :key="group.label" class="meal-group">
    <legend>{{ group.label }}</legend>
    <div class="choices">
      <label v-for="time in group.times" :key="time">
        <input v-model="draft.service_time" name="service_time" type="radio" :value="time" required /> {{ timeLabel(time) }}
      </label>
    </div>
  </fieldset>
</template>
<template v-if="step === 4">
<label>{{ t('Nom','Name') }}<input v-model.trim="draft.customer_name" autocomplete="name" minlength="2" maxlength="120" required pattern=".*\S.*\S.*"
  :aria-invalid="invalid.name" :aria-describedby="invalid.name ? 'name-error' : undefined" @invalid="invalid.name = true" @input="invalid.name = false" /></label>
<small v-if="invalid.name" id="name-error" role="alert">{{ t('Indiquez au moins deux caractères.', 'Enter at least two characters.') }}</small>
<label>E-mail<input v-model.trim="draft.customer_email" type="email" autocomplete="email" required :aria-invalid="invalid.email" :aria-describedby="invalid.email ? 'email-error' : undefined" @invalid="invalid.email = true" @input="invalid.email = false" /></label>
<small v-if="invalid.email" id="email-error" role="alert">{{ t('Saisissez une adresse e-mail valide.', 'Enter a valid email address.') }}</small>
<label>{{ t('Téléphone (facultatif)','Phone (optional)') }}<input v-model.trim="draft.customer_phone" type="tel" autocomplete="tel" maxlength="30" /></label>
<p>{{ t('Pour signaler une allergie ou poser une question à la cuisine, appelez le', 'To tell us about an allergy or ask the kitchen a question, call') }}
  <a :href="phone.href">{{ phone.international }}</a>.
</p>
<p>{{ t('Nous utilisons vos coordonnées pour traiter votre demande et gérer votre réservation. Cloudflare Turnstile protège le formulaire contre les envois automatisés.', 'We use your contact details to handle your request and manage your booking. Cloudflare Turnstile protects the form from automated submissions.') }}
  <a :href="pathFor('privacy')" target="_blank" rel="noopener noreferrer">{{ t('Confidentialité (nouvel onglet)', 'Privacy (opens in a new tab)') }}</a>
</p>
<ReservationTurnstile ref="widget" v-model="token" /></template></template>
<p v-if="error" role="alert">{{ error }} <a v-if="cancellation" :href="phone.href">{{ phone.international }}</a></p>
<RouterLink v-if="cancellation" :to="pathFor('home')">{{ t('Garder ma réservation', 'Keep my booking') }}</RouterLink>
<button v-if="cancellation || step !== 2" :disabled="busy || (!cancellation && (!schedule || ((step === 3 && !times.length) || (step === 4 && !token))))">
{{ busy ? t('Envoi…','Sending…') : cancellation ? t('Confirmer l’annulation','Confirm cancellation') : step === 4 ? t('Envoyer ma demande','Send booking request') : t('Continuer','Continue') }}</button>
<button v-if="step > 1 && !cancellation" type="button" class="back" :disabled="busy" @click="editStep(step - 1)">{{ t('Retour','Back') }}</button>
</form>
</main>
<footer><SiteLegalLinks /></footer>
</div></div>
</template>
<style scoped>
.paper{--background:#faf2e4;--color:#35261e}.public-booking{max-width:32rem;margin:auto;padding:1.4rem 1rem 4rem}header{display:flex;align-items:center;justify-content:space-between}header a{text-decoration:none;font:bold 1.3rem Georgia;color:inherit}h1{font:2.8rem Georgia;color:#98262b}form{display:grid;gap:1rem}fieldset{display:grid;gap:1rem;padding:1rem;border:1px solid #bea995}input:not([type=radio],[type=checkbox]){display:block;margin-top:.4rem;padding:.75rem;width:100%;box-sizing:border-box;border:1px solid #8c7969;border-radius:.5rem;background:white;color:#35261e;font:inherit}button{padding:.85rem 1.2rem;border-radius:.45rem;background:#98262b;color:white;font-weight:650}button:disabled{opacity:.55}.back{background:transparent;color:#98262b}
footer { margin-top: 2rem; }
a { color: #912521; text-decoration: underline; }
:where(a, button, input, h2):focus-visible { outline: 2px solid #35261e; outline-offset: 3px; }
.paper { padding: var(--safe-top) var(--safe-right) var(--safe-bottom) var(--safe-left); color: var(--color); background: var(--background); min-height: 100svh; }
form > *, fieldset { min-width: 0; }
a, [role=alert] { color: #8b201c; }
.booking-summary button { min-height: 44px; color: #79231e; background: transparent; border: 0; padding-inline: .25rem; text-decoration: underline; text-underline-offset: .25rem; }
h2 { margin: 0; font: 1.65rem Georgia,serif; }
h1 { font-size: clamp(2rem,8vw,2.8rem); }
@media(max-width:360px) { .calendar-grid { gap: .2rem; } }
</style>
<style scoped>
h2 { margin: 0; font: 1.9rem Georgia; }
.guest-count, .choices { display: flex; flex-wrap: wrap; align-items: center; gap: .65rem; }
.guest-count button { min-width: 3rem; min-height: 3rem; padding: .3rem; font-size: 1.5rem; }
.guest-count output { padding: .5rem; font-weight: 650; }
.choices button, .choices label { border: 1px solid #bea995; border-radius: .65rem; background: #fff9ee; color: #35261e; padding: .75rem; }
.choices button[aria-pressed=true], .choices label:has(:checked) { border-color: #98262b; background: #98262b; color: white; }
.choices input { accent-color: #98262b; }
.meal-group { background: #f2e5d4; border-radius: 1rem; margin: 0; }
.meal-group legend { padding-inline: .45rem; font: 700 1.35rem Georgia; }
.meal-group label { min-width: 5.5rem; text-align: center; }
.calendar-header { display: grid; grid-template-columns: 44px 1fr 44px; gap: .5rem; text-align: center; align-items: center; }
.calendar-header strong { text-transform: capitalize; }
.calendar-header button { font-size: 1.5rem; }
.calendar-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: .2rem; text-align: center; align-items: center; }
.calendar-grid span { font-size: .75rem; padding-block: .25rem; }
.calendar-grid button, .calendar-header button { padding: 0; min-height: 44px; }
.calendar-grid button:disabled { color: #67584e; background: transparent; opacity: .65; }
.calendar-grid button[aria-pressed=true] { outline: 2px solid #98262b; outline-offset: 2px; }
[role=alert] { color: #98262b; }
.progress-track { display: flex; gap: .35rem; }
.progress-track i { flex: 1; height: .25rem; border-radius: 1rem; background: #ddcbb5; }
.progress-track .filled { background: #912521; }
.booking-summary { display: flex; gap: .4rem; flex-wrap: wrap; }
.receipt { margin-block: 2rem; padding: clamp(1.4rem, 5vw, 2.5rem); background: #fffaf1; border: 1px solid #d7c4aa; border-top: 5px solid #912521; }
.receipt h1 { margin: 1rem 0; font-style: italic; line-height: 1; }
.receipt-brand { letter-spacing: .08em; font-size: .8rem; text-transform: uppercase; }
.receipt-details { display: grid; gap: .6rem; border-block: 1px dashed #b7a18c; padding: 1.2rem 0; margin: 1.5rem 0 .8rem; }
.receipt-details strong { font: 1.45rem Georgia, serif; }
.receipt-details address { font-style: normal; }
.receipt-actions { display: flex; flex-wrap: wrap; column-gap: 1.25rem; }
.receipt-actions :is(a, button) {
  display: inline-flex; align-items: center; min-height: 44px; padding: 0;
  border: 0; border-radius: 0; background: transparent; color: #912521;
  font: inherit; text-decoration: underline; text-underline-offset: .2em; cursor: pointer;
}
@media (max-width: 32rem) {
  .receipt-actions { flex-direction: column; align-items: flex-start; }
}
</style>
