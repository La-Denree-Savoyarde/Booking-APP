<script setup lang="ts">
import { onBeforeUnmount, onDeactivated, ref } from 'vue'

defineProps<{ label: string; question: string }>()
const emit = defineEmits<{ remove: [] }>()
const control = ref<HTMLButtonElement>()
defineExpose({ focus: () => control.value?.focus() })
const duration = 1100
const pressing = ref(false)
const ready = ref(false)
let pointer: number | undefined
let timer: number
let interrupted = false

function stop() {
  window.clearTimeout(timer)
  pointer = undefined
  pressing.value = ready.value = false
  window.removeEventListener('blur', cancel)
  document.removeEventListener('visibilitychange', cancel)
}
function cancel() {
  if (pressing.value) interrupted = true
  stop()
}
function start(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0) return
  const button = event.currentTarget as HTMLButtonElement
  if (button.matches(':disabled')) return
  interrupted = false
  pointer = event.pointerId
  button.setPointerCapture(pointer)
  pressing.value = true
  timer = window.setTimeout(() => (ready.value = true), duration)
  window.addEventListener('blur', cancel)
  document.addEventListener('visibilitychange', cancel)
}
function moved(event: PointerEvent) {
  if (pointer !== event.pointerId) return
  const rect = (event.currentTarget as HTMLButtonElement).getBoundingClientRect()
  if (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  )
    cancel()
}
function release(event: PointerEvent) {
  if (pointer !== event.pointerId) return
  moved(event)
  const confirmed = ready.value && !(event.currentTarget as HTMLButtonElement).matches(':disabled')
  stop()
  if (confirmed) {
    interrupted = true
    emit('remove')
  }
}
function click(event: MouseEvent, question: string) {
  // Keyboard, assistive technology and short taps keep the explicit confirmation path.
  if (event.detail && interrupted) return
  if (window.confirm(question)) emit('remove')
}
onDeactivated(cancel)
onBeforeUnmount(cancel)
</script>

<template>
  <button
    type="button"
    ref="control"
    class="hold-delete"
    :class="{ pressing }"
    :style="{ '--hold-time': duration + 'ms' }"
    :aria-label="label"
    aria-description="Maintenez puis relâchez, ou activez le bouton pour demander confirmation."
    @pointerdown="start"
    @pointermove="moved"
    @pointerup="release"
    @pointercancel="cancel"
    @lostpointercapture="cancel"
    @blur="cancel"
    @keydown.esc="cancel"
    @contextmenu.prevent
    @click="click($event, question)"
  >
    <strong>{{ label }}</strong>
    <span>{{
      ready
        ? 'Relâchez pour supprimer'
        : pressing
          ? 'Glissez hors du bouton pour annuler'
          : 'Maintenez ou cliquez puis confirmez'
    }}</span>
  </button>
</template>
<style scoped>
.admin .hold-delete {
  display: grid;
  position: relative;
  isolation: isolate;
  width: 100%;
  margin-top: 0.7rem;
  overflow: hidden;
  border-color: #d8aca6;
  color: var(--danger);
  user-select: none;
  -webkit-touch-callout: none;
}
.hold-delete span {
  font-size: 0.8rem;
  font-weight: 500;
}
.hold-delete::before {
  position: absolute;
  inset: 0;
  z-index: -1;
  content: '';
  background: #ffe4e0;
  transform: scaleX(0);
  transform-origin: left;
}
.hold-delete.pressing::before {
  transform: scaleX(1);
  transition: transform var(--hold-time) linear;
}
</style>
