<script setup lang="ts">
import { english, toggleLanguage } from '../publicLanguage'
</script>

<template>
  <button type="button" @click="toggleLanguage" :aria-label="english ? 'Passer en français' : 'Switch to English'">
    <slot>{{ english ? 'FR' : 'EN' }}</slot>
  </button>
</template>
