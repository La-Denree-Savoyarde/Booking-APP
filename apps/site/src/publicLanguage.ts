import { ref } from 'vue'

export const english = ref(document.documentElement.lang === 'en')
export const t = (fr: string, en: string) => english.value ? en : fr
export function toggleLanguage() {
  english.value = !english.value
  document.documentElement.lang = english.value ? 'en' : 'fr'
}
