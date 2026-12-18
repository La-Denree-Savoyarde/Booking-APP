<script setup lang="ts">
import { onBeforeUnmount, onDeactivated, ref } from 'vue'
import AppIcon from './AppIcon.vue'

defineProps<{ name: string; disabled: boolean; canRaise: boolean; canLower: boolean }>()
defineEmits<{ edit: []; move: [-1 | 1]; remove: [] }>()
const trigger = ref<HTMLButtonElement>()
const panel = ref<HTMLDivElement>()
const open = ref(false)
function outside(event: Event) {
  const target = event.target as Node
  if (!trigger.value?.contains(target) && !panel.value?.contains(target)) close()
}
function close(restore = false) {
  open.value = false
  document.removeEventListener('pointerdown', outside)
  document.removeEventListener('focusin', outside)
  if (restore) trigger.value?.focus()
}
function toggle() {
  if (open.value) return close()
  open.value = true
  document.addEventListener('pointerdown', outside)
  document.addEventListener('focusin', outside)
}
onBeforeUnmount(() => close())
onDeactivated(() => close())
</script>
<template>
  <button
    type="button"
    ref="trigger"
    class="plain more"
    :aria-label="'Actions pour ' + name"
    :aria-expanded="open"
    :disabled="disabled"
    @click="toggle"
    @keydown.esc="close(true)"
  >
    <AppIcon name="more" />
  </button>
  <div
    v-if="open"
    ref="panel"
    class="dish-actions"
    role="group"
    :aria-label="'Actions pour ' + name"
    @click="close(true)"
    @keydown.esc.stop="close(true)"
  >
    <button type="button" :disabled="disabled" @click="$emit('edit')">Modifier</button>
    <button type="button" :disabled="disabled || !canRaise" @click="$emit('move', -1)">↑ Monter</button>
    <button type="button" :disabled="disabled || !canLower" @click="$emit('move', 1)">↓ Descendre</button>
    <button type="button" class="danger" :disabled="disabled" @click="$emit('remove')">Supprimer…</button>
  </div>
</template>
<style scoped>
.admin .more {
  width: var(--control-height);
  display: grid;
  place-items: center;
}
.dish-actions {
  grid-column: 1/-1;
  display: grid;
  gap: 6px;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 7rem), 1fr));
  background: var(--bg);
  border-radius: 14px;
  padding: 6px;
  transform-origin: top right;
  animation: open-menu var(--motion-slide) var(--motion-ease);
}
@keyframes open-menu {
  from {
    opacity: 0;
    transform: translateY(-6px) scale(0.9);
  }
}
</style>
