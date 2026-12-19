<script setup lang="ts">
defineProps<{ options: string[]; label: string }>()
const choice = defineModel<string>({ required: true })
</script>
<template>
  <div class="segments" role="group" :aria-label="label">
    <span aria-hidden="true" :style="{ '--selected': Math.max(0, options.indexOf(choice)) }"></span>
    <button
      v-for="(option, index) in options"
      :key="option"
      :style="{ gridColumn: index + 1 }"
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
  grid-auto-columns: minmax(0, 1fr);
  --gap: 4px;
  gap: var(--gap);
  padding: 3px;
  border: 1px solid var(--line);
  border-radius: 15px;
  background: var(--paper);
  margin-block: 14px;
}
.segments span {
  grid-area: 1 / 1;
  transform: translateX(calc(var(--selected) * (100% + var(--gap))));
  border-radius: var(--control-radius);
  background: var(--pine);
  transition: transform var(--motion-slide) var(--motion-spring);
  pointer-events: none;
}
.segments button {
  position: relative;
  grid-row: 1;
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
@media (prefers-reduced-motion: reduce) {
  .segments span {
    grid-column: calc(var(--selected) + 1);
    transform: none;
  }
}
</style>
