<script setup lang="ts">
import { ref } from 'vue'
import StaffButton from './StaffButton.vue'

defineProps<{ titleId: string; title: string; busy: boolean }>()
defineEmits<{ close: [] }>()
const element = ref<HTMLDialogElement>()
function close() {
  element.value?.close()
}
defineExpose({ close, showModal: () => element.value?.showModal() })
</script>
<template>
  <dialog
    ref="element"
    :aria-labelledby="titleId"
    :aria-busy="busy || undefined"
    @cancel="busy && $event.preventDefault()"
    @close="$emit('close')"
  >
    <header class="row dialog-heading">
      <h2 :id="titleId">{{ title }}</h2>
      <StaffButton :disabled="busy" @click="close">Fermer</StaffButton>
    </header>
    <slot />
  </dialog>
</template>
<style scoped>
:where(.dialog-heading) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}
.dialog-heading button {
  flex: none;
}
</style>
