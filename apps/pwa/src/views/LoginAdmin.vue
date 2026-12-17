<script setup lang="ts">
import { ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    step?: 'credentials' | 'second-factor'
    submitting?: boolean
    error?: string
  }>(),
  {
    step: 'credentials',
    submitting: false,
  },
)

const emit = defineEmits<{
  credentials: [value: { username: string; password: string }]
  verify: [code: string]
  cancel: []
}>()

const heading = ref<HTMLHeadingElement>()
watch(
  () => props.step,
  () => heading.value?.focus(),
  { flush: 'post' },
)

function submit(event: SubmitEvent) {
  if (props.submitting || !(event.currentTarget instanceof HTMLFormElement)) return
  const fields = new FormData(event.currentTarget)

  if (props.step === 'second-factor') {
    const code = String(fields.get('code') ?? '').trim()
    if (code) emit('verify', code)
    return
  }

  const username = String(fields.get('username') ?? '').trim()
  const password = String(fields.get('password') ?? '')
  if (username && password) emit('credentials', { username, password })
}
</script>

<template>
  <section class="login" aria-labelledby="login-title">
    <h2 id="login-title" ref="heading" tabindex="-1">
      {{ step === 'second-factor' ? 'Double authentification' : 'Accès à l’équipe' }}
    </h2>
    <p v-if="error" class="notice" role="alert">{{ error }}</p>
    <form :key="step" @submit.prevent="submit">
      <fieldset class="credentials" :disabled="submitting">
        <template v-if="step === 'credentials'">
          <label
            >Identifiant
            <input
              type="text"
              name="username"
              autocomplete="username"
              autocapitalize="none"
              spellcheck="false"
              required
            />
          </label>
          <label
            >Mot de passe
            <input type="password" name="password" autocomplete="current-password" required />
          </label>
          <button type="submit">Se connecter</button>
        </template>
        <template v-else>
          <label
            >Code de vérification
            <input
              type="text"
              name="code"
              inputmode="numeric"
              autocomplete="one-time-code"
              pattern="[0-9]{6}"
              maxlength="6"
              required
            />
          </label>
          <button type="submit">Vérifier le code</button>
          <button class="cancel" type="button" @click="emit('cancel')">Revenir à la connexion</button>
        </template>
      </fieldset>
    </form>
  </section>
</template>

<style scoped>
.login {
  padding: clamp(1rem, 4vw, 1.5rem);
  border: 1px solid #dae3e2;
  border-radius: 1rem;
  background: white;
}
.login h2 {
  margin: 0 0 1rem;
  font-size: 1.25rem;
}
fieldset {
  min-inline-size: 0;
  padding: 0;
  border: 0;
  margin: 0;
}
.notice {
  padding: 0.7rem 0.85rem;
  background: #ffebc7;
  color: #694510;
  border-radius: 0.55rem;
}
.credentials label {
  display: grid;
  gap: 0.35rem;
  margin-bottom: 0.8rem;
  font-weight: 600;
}
.credentials input,
button {
  width: 100%;
  min-width: 0;
  min-height: 44px;
  border: 1px solid #aabfbd;
  border-radius: 0.55rem;
  padding: 0.45rem 0.65rem;
  font: inherit;
  color: inherit;
  background: #f4f6f5;
}
.cancel {
  margin-top: 0.55rem;
}
button:disabled {
  background: #e5edf0;
  color: #385564;
}
:focus-visible {
  outline: 3px solid #a75c15;
  outline-offset: 2px;
}
</style>
