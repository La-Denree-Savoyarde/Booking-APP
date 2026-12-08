<script setup lang="ts">
import { computed, ref } from 'vue'
import { IonApp, IonContent, IonPage } from '@ionic/vue'
import { useRoute } from 'vue-router'
import BookingFields from './BookingFields.vue'
import ReservationTurnstile from './ReservationTurnstile.vue'
import { restaurantToday } from './reservationDemo'
import { bookingError, newBooking, reservationsApi } from './reservations'

const route = useRoute()
const cancellation = computed(() => String(route.params.token || ''))
const draft = ref(newBooking(restaurantToday()))
const widget = ref<InstanceType<typeof ReservationTurnstile>>()
const token = ref('')
const newsletter = ref(false)
const busy = ref(false)
const error = ref('')
const success = ref('')
async function submit() {
  if (busy.value || success.value) return
  const cancel = cancellation.value
  if (!cancel && (!token.value || draft.value.customer_name.length < 2)) return
  busy.value = true
  error.value = ''
  try {
    if (cancel) {
      await reservationsApi.cancel(cancel)
      success.value = 'Votre réservation a été annulée.'
    } else {
      const result = await reservationsApi.reserve(draft.value, token.value, newsletter.value)
      success.value = result.status === 'confirmed' ? 'Votre réservation est confirmée.' :
        'Votre demande a été reçue. Elle est en attente de confirmation par le restaurant.'
    }
  } catch (cause) {
    error.value = bookingError(cause)
    if (!cancel) widget.value?.reset()
  } finally { busy.value = false }
}
</script>
<template>
  <IonApp><IonPage><IonContent>
    <main class="public-booking">
      <strong>La Denrée Savoyarde</strong>
      <h1>{{ cancellation ? 'Annuler ma réservation' : 'Réserver une table' }}</h1>
      <p v-if="success" role="status">{{ success }}</p>
      <form v-else @submit.prevent="submit">
        <p v-if="cancellation">Confirmez-vous l’annulation de votre réservation ?</p>
        <template v-else>
          <BookingFields :draft="draft" customer />
          <label><input v-model="newsletter" type="checkbox" /> Je souhaite recevoir les actualités du restaurant.</label>
          <ReservationTurnstile ref="widget" v-model="token" />
        </template>
        <p v-if="error" role="alert">{{ error }}</p>
        <button :disabled="busy || (!cancellation && (!token || draft.customer_name.length < 2))">
          {{ busy ? 'Envoi…' : cancellation ? 'Confirmer l’annulation' : 'Envoyer ma demande' }}
        </button>
      </form>
    </main>
  </IonContent></IonPage></IonApp>
</template>
<style scoped>
.public-booking { max-width:32rem; margin:auto; padding:32px 18px 60px; color:#153932 }
form { display:grid; gap:18px }
button { padding:16px; border-radius:10px; background:#17483d; color:white; font-weight:600 }
button:disabled { opacity:.55 }
[role=alert] { color:#a13628 }
</style>
