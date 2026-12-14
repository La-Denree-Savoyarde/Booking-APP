<script setup lang="ts">
import { faqSections } from '../seo'
import { phone } from '../contact'
import { t, english, pathFor } from '../publicLanguage'
</script>
<template>
  <div id="faq" class="faq faq-page">
    <p class="eyebrow">La Denrée Savoyarde · Yvoire</p>
    <h1>{{ t('Questions fréquentes', 'Frequently asked questions') }}</h1>
    <section v-for="group in faqSections[english ? 'en' : 'fr']" :key="group.title">
      <h2>{{ group.title }}</h2>
      <details v-for="[question, answer, ferryLink] in group.items" :key="question">
        <summary>{{ question }}</summary>
        <p>{{ answer }}</p>
        <a v-if="ferryLink" class="faq-more" href="https://www.cgn.ch/fr/horaires-billets">{{ ferryLink }}</a>
      </details>
    </section>
    <div class="actions">
      <RouterLink class="cta" :to="pathFor('booking')">{{
        t('Réserver une table', 'Book a table')
      }}</RouterLink>
      <a :href="phone.href">{{ english ? phone.international : phone.national }}</a>
    </div>
  </div>
</template>
