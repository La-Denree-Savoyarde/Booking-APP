<script setup lang="ts">
import { pathFor, t } from '../publicLanguage'
</script>

<template>
  <nav class="site-legal-links" :aria-label="t('Informations légales', 'Legal information')">
    <a :href="pathFor('legal')">{{ t('Mentions légales', 'Legal notice') }}</a>
    <a :href="pathFor('privacy')">{{ t('Confidentialité', 'Privacy') }}</a>
  </nav>
</template>

<style scoped>
.site-legal-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem 1.25rem;
}
a {
  color: #912521;
  text-decoration: underline;
  text-underline-offset: 0.15em;
}
a:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 3px;
}
</style>
