<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { english } from '../publicLanguage'
import { pages, type Page } from '../seo'
const route = useRoute()
const target = computed(() => ({
  path:
    route.meta.page === 'cancel'
      ? (english.value ? '' : '/en') + '/cancel/' + encodeURIComponent(String(route.params.token))
      : pages[route.meta.page as Page][english.value ? 'fr' : 'en'][0],
  hash: route.hash,
}))
</script>

<template>
  <RouterLink
    :to="target"
    :hreflang="english ? 'fr' : 'en'"
    :aria-label="english ? 'FR · Passer en français' : 'EN · Switch to English'"
  >
    {{ english ? 'FR' : 'EN' }}
  </RouterLink>
</template>
