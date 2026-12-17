import { ref } from 'vue'
import { pages, type Page } from './seo'

export const english = ref(false)
export const t = (fr: string, en: string) => (english.value ? en : fr)
export const pathFor = (page: Page) => pages[page][english.value ? 'en' : 'fr'][0]
