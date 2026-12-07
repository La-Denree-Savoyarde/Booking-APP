<script setup lang="ts">
import { ref } from 'vue'

defineProps<{ services: readonly string[] }>()

const dialog = ref<HTMLDialogElement>()
const confirmationUnavailable = ref(false)
const source = ref('')
const guest = ref('')
const day = ref('')
const service = ref('')
const guests = ref<number | ''>('')

function open(selectedDay: string, selectedService: string) {
  confirmationUnavailable.value = false
  source.value = ''
  guest.value = ''
  day.value = selectedDay
  service.value = selectedService
  guests.value = ''
  dialog.value?.showModal()
}

function confirm() {
  confirmationUnavailable.value = true
}

defineExpose({ open })
</script>

<template>
  <dialog ref="dialog" aria-labelledby="manual-title">
    <h2 id="manual-title">Nouvelle réservation</h2>
    <form @submit.prevent="confirm">
      <p>Utilisez des données fictives pour essayer le formulaire.</p>
      <label>Origine
        <select v-model="source" required>
          <option value="" disabled>Choisir une origine</option>
          <option>Téléphone</option>
          <option>Passage</option>
        </select>
      </label>
      <label>Nom <input v-model.trim="guest" type="text" required pattern=".*\S.*" /></label>
      <div class="fields">
        <label>Date <input v-model="day" type="date" required min="0001-01-01" max="9999-12-31" /></label>
        <label>Service
          <select v-model="service" required>
            <option value="" disabled>Choisir un service</option>
            <option v-for="time in services" :key="time" :value="time">{{ time }}</option>
          </select>
        </label>
        <label>Nombre de personnes <input v-model.number="guests" type="number" inputmode="numeric" min="1" step="1" required /></label>
      </div>
      <p v-if="confirmationUnavailable" role="alert">
        Confirmation indisponible dans la démo. Le serveur doit valider la réservation et attribuer une table.
      </p>
      <div class="actions">
        <button class="primary" type="submit">Confirmer la réservation</button>
        <button type="button" @click="dialog?.close()">Fermer</button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
dialog { width: min(32rem, calc(100% - 1.5rem)); max-height: 90dvh; padding: 1.2rem; border: 1px solid #dae3e2; border-radius: 1rem; color: #152e35; background: white; }
dialog::backdrop { background: #132f3999; }
h2 { margin-top: 0; }
label { display: grid; gap: .25rem; margin-bottom: .75rem; font-size: .875rem; font-weight: 600; }
.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr)); gap: .5rem; }
button, input, select { min-height: 44px; border: 1px solid #aabfbd; border-radius: .55rem; padding: .45rem .6rem; background: white; color: inherit; font-size: 1rem; }
input, select { width: 100%; min-width: 0; }
button { cursor: pointer; }
.primary { background: #006961; color: white; border-color: #006961; }
.actions { display: flex; flex-wrap: wrap; gap: .5rem; }
[role="alert"] { color: #8a321e; }
:focus-visible { outline: 3px solid #a75c15; outline-offset: 2px; }
</style>
