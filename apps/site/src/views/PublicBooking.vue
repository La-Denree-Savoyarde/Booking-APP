<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { IonApp, IonContent, IonPage } from '@ionic/vue'
import { useRoute } from 'vue-router'
import { ApiError, getSchedule, type PublicSchedule } from '../../../../packages/shared/api'
import LanguageButton from '../components/LanguageButton.vue'
import SiteLegalLinks from '../components/SiteLegalLinks.vue'
import { english, t, pathFor } from '../publicLanguage'
import { bookingCopy } from '../seo'
import { services } from '../reservations'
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
async function fetchHours() {
  scheduleFailed.value = false
  try { schedule.value = await getSchedule() }
  catch { scheduleFailed.value = true }
}
onMounted(() => { if (!cancellation.value) void fetchHours() })
function servicesFor(date: string) {
  const hours = schedule.value
  const today = restaurantToday()
  if (!hours || !date || date < today || hours.upcoming_closures?.some(c => c.start_date <= date && date <= c.end_date)) return []
  const weekday = new Date(date + 'T12:00:00Z').getUTCDay()
  const now = new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Paris',hour:'2-digit',minute:'2-digit'}).format(new Date())
  const starts = (hours.weekly_hours ?? [])
    .filter(slot => slot.day_of_week === weekday && (date !== today || slot.open_time > now))
    .map(slot => slot.open_time)
  // The production API currently accepts only the two lunch start times.
  const demo = import.meta.env.DEV && import.meta.env.MODE === 'local-preview'
  return [...new Set(starts)].filter(time => demo || services.some(service => service === time)).sort()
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
function selectDate(date: string) {
  draft.value.booking_date = date
  error.value = ''
  step.value = 3
}
watch(times, value => { if (!value.some(time => time === draft.value.service_time)) draft.value.service_time = value[0] ?? '' })
watch(step, () => stepTitle.value?.focus(), { flush: 'post' })
function advance() {
  if (!cancellation.value && step.value < 4) { step.value++; return }
  void submit()
}
async function submit() {
  if (busy.value || success.value) return
  const cancel = cancellation.value
  if (!cancel && (!token.value || draft.value.customer_name.length < 2)) return
  if (!cancel && !servicesFor(draft.value.booking_date).some(time => time === draft.value.service_time)) {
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
      const result = await reservationsApi.reserve(draft.value, token.value)
      success.value = result.status === 'confirmed' ? t('Votre réservation est confirmée.', 'Your booking is confirmed.') :
        t('Votre demande a été reçue. Le restaurant doit encore la confirmer.', 'Request received. The restaurant will review your booking.')
      draft.value = newBooking(restaurantToday())
    }
  } catch (cause) {
    error.value = bookingError(cause)
    if (!cancel && cause instanceof ApiError && (cause.status === 409 || /closed|past|fully booked/i.test(cause.detail))) {
      step.value = 2
      token.value = ''
      void fetchHours()
    }
    if (!cancel) widget.value?.reset()
  } finally { busy.value = false }
}
</script>
<template>
<IonApp><IonPage><IonContent class="paper"><main class="public-booking">
<header><RouterLink :to="pathFor('home')">La Denrée Savoyarde</RouterLink><LanguageButton /></header>
<h1>{{ cancellation ? t('Annuler ma réservation','Cancel my booking') : bookingText.heading }}</h1>
<template v-if="!cancellation && !success && step === 1">
  <p>{{ bookingText.intro }}</p>
  <p>{{ bookingText.confirmation }}</p>
  <p>{{ bookingText.conditions }}</p>
</template>
<p v-if="success" role="status">{{ success }}</p>
<form v-else @submit.prevent="advance">
<p v-if="cancellation">{{ t('Confirmez-vous l’annulation de votre réservation ?', 'Cancel this booking?') }}</p>
<template v-else>
<p aria-live="polite">{{ t('Étape','Step') }} {{ step }} / 4</p>
<h2 ref="stepTitle" tabindex="-1">{{ titles[step - 1] }}</h2>
<div v-if="step === 1" class="guest-count">
  <button type="button" :disabled="draft.party_size <= 1" :aria-label="t('Retirer une personne','Remove one guest')" @click="draft.party_size--">−</button>
  <output aria-live="polite">{{ draft.party_size }} {{ t(draft.party_size === 1 ? 'personne' : 'personnes', draft.party_size === 1 ? 'guest' : 'guests') }}</output>
  <button type="button" :disabled="draft.party_size >= 20" :aria-label="t('Ajouter une personne','Add one guest')" @click="draft.party_size++">+</button>
</div>
<template v-if="step === 2">
<p v-if="scheduleFailed" role="alert">{{ t('Horaires indisponibles.', 'Opening hours unavailable.') }} <button type="button" @click="fetchHours">{{ t('Réessayer','Retry') }}</button></p>
<p v-else-if="!schedule" role="status">{{ t('Chargement des horaires…','Loading opening hours…') }}</p>
<template v-else>
  <div class="calendar-header">
    <button type="button" :aria-label="t('Mois précédent','Previous month')" :disabled="calendarMonth <= monthStart(restaurantToday())" @click="moveMonth(-1)">‹</button>
    <strong aria-live="polite">{{ dateLabel(calendarMonth, { month: 'long', year: 'numeric' }) }}</strong>
    <button type="button" :aria-label="t('Mois suivant','Next month')" @click="moveMonth(1)">›</button>
  </div>
  <div class="calendar-grid" role="group" :aria-label="t('Jours du mois','Days of the month')">
    <span v-for="label in weekdayLabels" :key="label" aria-hidden="true">{{ label }}</span>
    <span v-for="index in weekday(calendarMonth)" :key="'empty-' + index" aria-hidden="true"></span>
    <button v-for="day in calendarDays" :key="day.date" type="button"
      :aria-label="dateLabel(day.date)" :aria-pressed="day.date === draft.booking_date && day.bookable"
      :disabled="!day.bookable" @click="selectDate(day.date)">{{ day.number }}</button>
  </div>
<p v-if="!calendarDays.some(day => day.bookable)" role="status">
  {{ t('Aucun service publié ce mois-ci. Pour vous renseigner, appelez le', 'No services are scheduled this month. For enquiries, call') }}
  <a href="tel:+33607691513">+33 6 07 69 15 13</a>.
</p>
</template></template>
<p v-if="step === 3">{{ dateLabel(draft.booking_date) }}</p>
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
<p>{{ draft.party_size }} {{ t('personnes','guests') }} · {{ new Intl.DateTimeFormat(t('fr','en'),{dateStyle:'long'}).format(new Date(draft.booking_date+'T12:00:00')) }} · {{ draft.service_time }}</p>
<label>{{ t('Nom','Name') }}<input v-model.trim="draft.customer_name" autocomplete="name" minlength="2" maxlength="120" required /></label>
<label>E-mail<input v-model.trim="draft.customer_email" type="email" autocomplete="email" required /></label>
<label>{{ t('Téléphone (facultatif)','Phone (optional)') }}<input v-model.trim="draft.customer_phone" type="tel" autocomplete="tel" maxlength="30" /></label>
<p>{{ t('Pour signaler une allergie ou poser une question à la cuisine, appelez le', 'To tell us about an allergy or ask the kitchen a question, call') }}
  <a href="tel:+33607691513">+33 6 07 69 15 13</a>.
</p>
<p>{{ t('Nous utilisons vos coordonnées pour traiter votre demande et gérer votre réservation. Cloudflare Turnstile protège le formulaire contre les envois automatisés.', 'We use your contact details to handle your request and manage your booking. Cloudflare Turnstile protects the form from automated submissions.') }}
  <a :href="pathFor('privacy')" target="_blank" rel="noopener noreferrer">{{ t('Confidentialité (nouvel onglet)', 'Privacy (opens in a new tab)') }}</a>
</p>
<ReservationTurnstile ref="widget" v-model="token" /></template></template>
<p v-if="error" role="alert">{{ error }}</p>
<button v-if="cancellation || step !== 2" :disabled="busy || (!cancellation && ((step === 3 && !times.length) || (step === 4 && !token)))">
{{ busy ? t('Envoi…','Sending…') : cancellation ? t('Confirmer l’annulation','Confirm cancellation') : step === 4 ? t('Envoyer ma demande','Send booking request') : t('Continuer','Continue') }}</button>
<button v-if="step > 1 && !cancellation" type="button" class="back" :disabled="busy" @click="step--; token=''; error=''">{{ t('Retour','Back') }}</button>
</form>
<footer><SiteLegalLinks /></footer>
</main></IonContent></IonPage></IonApp>
</template>
<style scoped>
.paper{--background:#faf2e4;--color:#35261e}.public-booking{max-width:32rem;margin:auto;padding:1.4rem 1rem 4rem}header{display:flex;align-items:center;justify-content:space-between}header a{font:bold 1.3rem Georgia;color:inherit}h1{font:2.8rem Georgia;color:#98262b}form{display:grid;gap:1rem}fieldset{display:grid;gap:1rem;padding:1rem;border:1px solid #bea995}input:not([type=radio],[type=checkbox]){display:block;margin-top:.4rem;padding:.75rem;width:100%;box-sizing:border-box;border:1px solid #8c7969;border-radius:.5rem;background:white;color:#35261e;font:inherit}button{padding:.85rem 1.2rem;border-radius:2rem;background:#98262b;color:white;font-weight:650}button:disabled{opacity:.55}.back{background:transparent;color:#98262b}
footer { margin-top: 2rem; }
a { color: #912521; text-decoration: underline; }
:where(a, button, input, h2):focus-visible { outline: 2px solid #35261e; outline-offset: 3px; }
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
</style>
