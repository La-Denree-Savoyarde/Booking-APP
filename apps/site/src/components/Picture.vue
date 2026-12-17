<script setup lang="ts">
import { computed } from 'vue'
import pictures from '../pictures.json'
const props = defineProps<{ name: string; sizes: string; priority?: boolean; alt?: string }>()
const info = computed(() => (pictures as Record<string, typeof pictures.hero>)[props.name])
</script>
<template>
  <picture v-if="info">
    <source type="image/avif" :srcset="info.avif" :sizes="sizes" />
    <source type="image/webp" :srcset="info.webp" :sizes="sizes" />
    <img
      :src="info.src"
      :srcset="info.fallback"
      :sizes="sizes"
      :width="info.width"
      :height="info.height"
      :alt="alt || ''"
      :loading="priority ? 'eager' : 'lazy'"
      :fetchpriority="priority ? 'high' : 'auto'"
      decoding="async"
    />
  </picture>
</template>
