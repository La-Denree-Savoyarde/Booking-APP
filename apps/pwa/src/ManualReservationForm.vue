<script setup lang="ts">
import { computed, onDeactivated, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { decisions, sources, statusLabels, type Reservation, type ReservationStatus } from './reservationDemo'

const props = defineProps<{ readOnly: boolean }>()
const emit = defineEmits<{ save: [Reservation] }>()
const dialog = ref<HTMLDialogElement>()
const form = ref<HTMLFormElement>()
const draft = ref<Reservation>()
const decision = ref<ReservationStatus>()
const decisionLabels: Record<ReservationStatus, string> = {
  confirmed: 'Confirmer la demande',
  rejected: 'Refuser la demande',
  seated: 'Le groupe est installé',
  completed: 'Service terminé',
  cancelled: 'Annuler la réservation',
  pending: statusLabels.pending,
}
const title = computed(() => decision.value ? 'Confirmer la décision' : draft.value?.id ? 'Fiche de réservation' : 'Nouvelle réservation')

function open(reservation: Reservation) {
  draft.value = { ...reservation }
  decision.value = undefined
  dialog.value?.showModal()
}

function close() {
  dialog.value?.close()
}

function save(status = draft.value?.status) {
  if (props.readOnly || !draft.value || !status) return
  const name = draft.value.name.trim()
  const party = Number(draft.value.party)
  if (!name || !Number.isSafeInteger(party) || party < 1) return
  emit('save', { ...draft.value, name, party, status })
  close()
}

function changeStatus(next: ReservationStatus) {
  if (!draft.value || !decisions[draft.value.status].includes(next) || !form.value?.reportValidity()) return
  if (next === 'rejected' || next === 'cancelled') {
    decision.value = next
    return
  }
  save(next)
}

onDeactivated(close)
defineExpose({ open })
</script>

<template>
  <dialog ref="dialog" aria-labelledby="reservation-title">
    <header class="bar">
      <h2 id="reservation-title">{{ title }}</h2>
      <button class="flat" type="button" aria-label="Fermer" @click="close"><AppIcon name="x" /></button>
    </header>
    <template v-if="draft">
      <template v-if="decision">
        <p>{{ draft.name }} · {{ draft.date }} · {{ draft.time }}</p>
        <p>Nouvel état · {{ statusLabels[decision] }}</p>
        <button class="wide primary" type="button" @click="save(decision)">Valider dans la démo</button>
        <button class="wide" type="button" @click="decision = undefined">Retour à la fiche</button>
      </template>
      <template v-else>
        <small>{{ draft.id ? statusLabels[draft.status] : 'Ajout manuel' }} · Démonstration</small>
        <dl v-if="readOnly" class="profile">
          <div><dt>Nom</dt><dd>{{ draft.name }}</dd></div>
          <div><dt>Contact</dt><dd>{{ draft.contact || 'Aucun contact' }}</dd></div>
          <div><dt>Date et heure</dt><dd>{{ draft.date }} · {{ draft.time }}</dd></div>
          <div><dt>Couverts</dt><dd>{{ draft.party }}</dd></div>
          <div><dt>Table</dt><dd>{{ draft.table || 'Sans table' }}</dd></div>
          <div><dt>Origine</dt><dd>{{ draft.source }}</dd></div>
        </dl>
        <form v-else ref="form" @submit.prevent="save()">
          <label>Nom <input v-model="draft.name" type="text" pattern=".*\S.*" required /></label>
          <label>Contact <input v-model.trim="draft.contact" type="text" placeholder="Téléphone, e-mail ou autre indication" /></label>
          <label>Date <input v-model="draft.date" type="date" min="0001-01-01" max="9999-12-31" required /></label>
          <div class="fields">
            <label>Heure <input v-model="draft.time" type="time" required /></label>
            <label>Couverts <input v-model.number="draft.party" type="number" min="1" step="1" inputmode="numeric" required /></label>
          </div>
          <label>Table (facultative) <input v-model.trim="draft.table" type="text" /></label>
          <label>Origine
            <select v-model="draft.source">
              <option v-for="source in sources" :key="source">{{ source }}</option>
            </select>
          </label>
          <button v-for="next in draft.id ? decisions[draft.status] : []" :key="next"
            class="wide" :class="{ danger: next === 'cancelled' || next === 'rejected' }" type="button"
            @click="changeStatus(next)">{{ decisionLabels[next] }}</button>
          <button class="wide primary" type="submit">{{ draft.id ? 'Enregistrer les modifications' : 'Ajouter et confirmer' }}</button>
        </form>
      </template>
    </template>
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
.profile div { display: grid; gap: 2px; margin-block: 10px; }
.profile dt { color: var(--soft); font-size: 13px; }
.profile dd { margin: 0; }
</style>
