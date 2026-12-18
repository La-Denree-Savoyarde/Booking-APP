<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount, onActivated } from 'vue'
const props = defineProps<{ options: string[]; label: string }>()
const choice = defineModel<string>({ required: true })
const track = ref<HTMLElement>()
const marker = ref<{ width: string; height: string; transform: string }>()
// Preserve fractional widths when the available space is split three ways.
function measure() {
  const container = track.value
  const selected = container?.querySelector('button[aria-pressed="true"]')?.getBoundingClientRect()
  if (!container || !selected?.width) return
  const bounds = container.getBoundingClientRect()
  const x = selected.left - bounds.left - container.clientLeft
  const y = selected.top - bounds.top - container.clientTop
  marker.value = {
    width: selected.width + 'px',
    height: selected.height + 'px',
    transform: 'translate(' + x + 'px,' + y + 'px)',
  }
}
const observer = new ResizeObserver(measure)
onMounted(() => observer.observe(track.value!))
onActivated(measure)
onBeforeUnmount(() => observer.disconnect())
watch([choice, () => props.options], measure, { flush: 'post' })
</script>
<template>
  <div ref="track" class="segments" role="group" :aria-label="label">
    <span v-if="marker" aria-hidden="true" :style="marker"></span>
    <button
      v-for="option in options"
      :key="option"
      type="button"
      :aria-pressed="option === choice"
      @click="choice = option"
    >
      <slot :option="option">{{ option }}</slot>
    </button>
  </div>
</template>
<style scoped>
.segments {
  position: relative;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 4.125rem), 1fr));
  gap: 4px;
  padding: 3px;
  border: 1px solid var(--line);
  border-radius: 15px;
  background: var(--paper);
  margin-block: 14px;
}
.segments span {
  position: absolute;
  top: 0;
  left: 0;
  border-radius: var(--control-radius);
  background: var(--pine);
  transition: transform var(--motion-slide) var(--motion-spring);
  pointer-events: none;
}
.segments button {
  position: relative;
  min-height: var(--control-height);
  border-radius: var(--control-radius);
  background: transparent;
  color: var(--ink);
  padding: 5px 3px;
  font-size: 14px;
  font-weight: 550;
  transition: color var(--motion-fast);
}
.segments button[aria-pressed='true'] {
  color: white;
  font-weight: 700;
}
.segments:not(:has(span)) button[aria-pressed='true'] {
  background: var(--pine);
}
</style>
