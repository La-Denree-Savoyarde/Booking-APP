<script setup lang="ts">
defineProps<{ busy?: boolean }>()
</script>
<template>
  <svg v-if="busy" class="feedback sending" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" stroke-dasharray="40 17" />
  </svg>
  <svg v-else class="feedback" viewBox="0 0 24 24" aria-hidden="true">
    <path d="m3 12 6 6L21 6" />
  </svg>
</template>
<style scoped>
.feedback {
  width: 1.2em;
  height: 1.2em;
  flex: none;
  vertical-align: -0.2em;
  margin-inline-end: 0.35em;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.sending {
  animation: spin 0.8s linear infinite;
}
.feedback path {
  stroke-dasharray: 28;
  animation: check 0.35s var(--motion-ease);
}
@keyframes spin {
  to {
    transform: rotate(1turn);
  }
}
@keyframes check {
  from {
    stroke-dashoffset: 28;
  }
}
</style>
