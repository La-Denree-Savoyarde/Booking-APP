<script setup lang="ts">
import { t, pathFor } from '../publicLanguage'
import { phone } from '../contact'
const name = defineModel<string>('name', { required: true })
const email = defineModel<string>('email', { required: true })
const telephone = defineModel<string>('telephone', { required: true })
const invalid = defineModel<{ name: boolean; email: boolean }>('invalid', { required: true })
</script>
<template>
  <label
    >{{ t('Nom', 'Name')
    }}<input
      v-model.trim="name"
      autocomplete="name"
      minlength="2"
      maxlength="120"
      required
      pattern=".*\S.*\S.*"
      :aria-invalid="invalid.name"
      :aria-describedby="invalid.name ? 'name-error' : undefined"
      @invalid="invalid.name = true"
      @input="invalid.name = false"
  /></label>
  <small v-if="invalid.name" id="name-error" role="alert">{{
    t('Indiquez au moins deux caractères.', 'Enter at least two characters.')
  }}</small>
  <label
    >E-mail<input
      v-model.trim="email"
      type="email"
      autocomplete="email"
      required
      :aria-invalid="invalid.email"
      :aria-describedby="invalid.email ? 'email-error' : undefined"
      @invalid="invalid.email = true"
      @input="invalid.email = false"
  /></label>
  <small v-if="invalid.email" id="email-error" role="alert">{{
    t('Saisissez une adresse e-mail valide.', 'Enter a valid email address.')
  }}</small>
  <label
    >{{ t('Téléphone (facultatif)', 'Phone (optional)')
    }}<input v-model.trim="telephone" type="tel" autocomplete="tel" maxlength="30"
  /></label>
  <p>
    {{
      t(
        'Pour signaler une allergie ou poser une question à la cuisine, appelez le',
        'To tell us about an allergy or ask the kitchen a question, call',
      )
    }}
    <a :href="phone.href">{{ phone.international }}</a>.
  </p>
  <p>
    {{
      t(
        'Nous utilisons vos coordonnées pour traiter votre demande et gérer votre réservation. Cloudflare Turnstile protège le formulaire contre les envois automatisés.',
        'We use your contact details to handle your request and manage your booking. Cloudflare Turnstile protects the form from automated submissions.',
      )
    }}
    <a :href="pathFor('privacy')" target="_blank" rel="noopener noreferrer">{{
      t('Confidentialité (nouvel onglet)', 'Privacy (opens in a new tab)')
    }}</a>
  </p>
</template>
<style scoped>
input:not([type='radio'], [type='checkbox']) {
  display: block;
  margin-top: 0.4rem;
  padding: 0.75rem;
  width: 100%;
  border: 1px solid #8c7969;
  border-radius: 0.5rem;
  background: white;
  color: var(--color);
}
</style>
