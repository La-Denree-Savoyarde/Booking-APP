<script setup lang="ts">
import { t } from '../publicLanguage'
const count = defineModel<number>({ required: true })
</script>
<template>
  <div class="guest-count">
    <button
      type="button"
      :disabled="count <= 1"
      :aria-label="t('Retirer une personne', 'Remove one guest')"
      @click="count--"
    >
      −
    </button>
    <output aria-live="polite"
      >{{ count }} {{ t(count === 1 ? 'personne' : 'personnes', count === 1 ? 'guest' : 'guests') }}</output
    >
    <button
      type="button"
      :disabled="count >= 20"
      :aria-label="t('Ajouter une personne', 'Add one guest')"
      @click="count++"
    >
      +
    </button>
  </div>
</template>
<style scoped>
.guest-count {
  display: grid;
  grid-template-columns: 3rem minmax(0, 1fr) 3rem;
  align-items: center;
}
.guest-count button {
  min-height: 3rem;
  padding: 0.3rem;
  font-size: 1.5rem;
}
.guest-count output {
  padding: 0.5rem;
  font-weight: 650;
  text-align: center;
  overflow-wrap: anywhere;
}
</style>
