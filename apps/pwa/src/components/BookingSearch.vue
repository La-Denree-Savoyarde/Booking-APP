<script setup lang="ts">
import { ref, nextTick } from 'vue'
import AppIcon from './AppIcon.vue'

const query = defineModel<string>({ required: true })
const input = ref<HTMLInputElement>()
const trigger = ref<HTMLButtonElement>()
const expanded = ref(false)
async function toggle() {
  expanded.value = !expanded.value
  if (!expanded.value) query.value = ''
  await nextTick()
  if (expanded.value) input.value?.focus()
  else trigger.value?.focus()
}
</script>
<template>
  <div class="search" :class="{ expanded }" @keydown.esc.prevent="expanded && toggle()">
    <button
      type="button"
      ref="trigger"
      :aria-expanded="expanded"
      :aria-label="expanded ? 'Fermer la recherche' : 'Rechercher une réservation'"
      @click="toggle"
    >
      <AppIcon :name="expanded ? 'x' : 'search'" /><span v-if="!expanded" class="search-label"
        >Rechercher</span
      >
    </button>
    <input
      v-if="expanded"
      ref="input"
      v-model="query"
      type="search"
      aria-label="Nom, téléphone ou table"
      placeholder="Nom, téléphone ou table"
      autocomplete="off"
    />
  </div>
</template>
<style scoped>
.search {
  display: flex;
  align-items: center;
  background: var(--paper);
  border: 1px solid var(--control-border);
  border-radius: var(--control-radius);
  width: min(9rem, 100%);
}
.search.expanded {
  width: 100%;
  animation: reveal-search var(--motion-slide) var(--motion-ease);
}
@keyframes reveal-search {
  from {
    transform: translateX(-6px);
    opacity: 0.6;
  }
}
.search:focus-within {
  border-color: var(--pine);
}
.search button {
  min-height: var(--control-height);
  min-width: var(--control-height);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: var(--pine);
  font-weight: 600;
  border-radius: var(--control-radius);
}
.search:not(.expanded) button {
  width: 100%;
}
.search input {
  min-height: var(--control-height);
  min-width: 0;
  width: 100%;
  padding: 6px 8px 6px 0;
  background: transparent;
  color: inherit;
  font-size: 16px;
  border: 0;
  border-radius: 8px;
}
</style>
