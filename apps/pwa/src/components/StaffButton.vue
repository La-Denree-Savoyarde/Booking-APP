<script setup lang="ts">
defineProps<{
  type?: 'button' | 'submit'
  variant?: 'primary' | 'danger'
  wide?: boolean
  busy?: boolean
  disabled?: boolean
}>()
</script>
<template>
  <button
    :type="type ?? 'button'"
    class="staff-action"
    :class="[variant, { wide }]"
    :disabled="disabled || busy"
    :aria-busy="busy || undefined"
  >
    <slot />
  </button>
</template>
<style>
.staff-action {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: 6px;
  min-width: 0;
  min-height: var(--control-height);
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: var(--control-radius);
  background: var(--paper);
  color: inherit;
}
.staff-action:where(.wide) {
  width: 100%;
  margin-top: 8px;
  font-weight: 550;
}
.staff-action:where(.primary) {
  background: var(--pine);
  color: white;
  border-color: transparent;
}
.staff-action:where(.danger) {
  color: var(--danger);
}
</style>
