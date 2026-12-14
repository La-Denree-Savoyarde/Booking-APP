<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, toRef, watch } from 'vue'
import { publishedPhoto, type MenuItem } from '../../../../packages/shared/menuApi'
import { categories, categoryOf, type Category } from '../../../../packages/shared/menuOrder'
import Picture from '../components/Picture.vue'
import pictures from '../pictures.json'
import { focusAndScroll } from '../focusAndScroll'
import { phone } from '../contact'
import { t, english } from '../publicLanguage'

const props = defineProps<{ items: MenuItem[]; loading: boolean; failed: boolean; freshness: string }>()
const items = toRef(props, 'items')
defineEmits<{ retry: [] }>()
const currency = computed(
  () => new Intl.NumberFormat(t('fr-FR', 'en-IE'), { style: 'currency', currency: 'EUR' }),
)
const englishCategories: Record<Category, string> = {
  Entrées: 'Starters',
  'Les fondues': 'Fondues',
  'Les spécialités franco-suisses': 'French and Swiss specialities',
  Accompagnements: 'Sides',
  Desserts: 'Desserts',
}
const groups = computed(() => {
  const names = new Map<string | undefined, string>(
    categories.map((category) => [category, t(category, englishCategories[category])]),
  )
  for (const item of items.value) {
    if (!item.customSection) continue
    const key = categoryOf(item)
    if (!names.has(key)) names.set(key, item.customSection)
  }
  names.set(undefined, t('Autres propositions', 'Other dishes'))
  return [...names]
    .map(([key, name], index) => ({
      id: 'menu-section-' + index,
      name,
      dishes: items.value.filter((item) => categoryOf(item) === key),
    }))
    .filter((group) => group.dishes.length)
})
const menuNav = ref<HTMLElement>()
const activeGroup = ref('')
function selectGroup(id: string) {
  activeGroup.value = id
  focusAndScroll(id)
}
let sections: IntersectionObserver | undefined
watch(
  [groups, menuNav],
  ([list, nav]) => {
    sections?.disconnect()
    activeGroup.value = list[0]?.id ?? ''
    if (!nav || !('IntersectionObserver' in window)) return
    const visible = new Set<string>()
    sections = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = entry.target.querySelector('h2')!.id
          if (entry.isIntersecting) visible.add(id)
          else visible.delete(id)
        }
        activeGroup.value = list.find((group) => visible.has(group.id))?.id ?? activeGroup.value
      },
      { rootMargin: '-90px 0px -25% 0px' },
    )
    document.querySelectorAll('.menu-section').forEach((section) => sections!.observe(section))
  },
  { immediate: true, flush: 'post' },
)
watch(
  activeGroup,
  (id) => {
    const nav = menuNav.value
    const button = nav?.querySelector<HTMLAnchorElement>(`[aria-controls="${id}"]`)
    if (nav && button) nav.scrollLeft = button.offsetLeft - (nav.clientWidth - button.offsetWidth) / 2
  },
  { flush: 'post' },
)
const lightbox = ref<HTMLDialogElement>()
const enlarged = ref<MenuItem>()
const missing = ref(new Set<string>())
function hasPicture(item: MenuItem) {
  return !missing.value.has(item.id) && (Object.hasOwn(pictures, 'dish-' + item.id) || publishedPhoto(item))
}
async function enlarge(item: MenuItem) {
  enlarged.value = item
  await nextTick()
  lightbox.value?.showModal()
}
watch(items, () => {
  missing.value.clear()
  if (lightbox.value?.open) lightbox.value.close()
})
onUnmounted(() => sections?.disconnect())
</script>
<template>
  <div class="menu-heading">
    <h1>{{ t('La carte', 'Our menu') }}</h1>
    <div class="crop menu-photo" aria-hidden="true">
      <Picture name="hero" priority sizes="(max-width: 759px) 850px, 140vw" />
    </div>
  </div>
  <p>
    {{ t('Une question sur les allergènes ? Appelez-nous au', 'Questions about allergens? Call us at') }}
    <a :href="phone.href">{{ phone.international }}</a>.
  </p>
  <p v-if="loading && !items.length" role="status">{{ t('Chargement…', 'Loading…') }}</p>
  <p v-else-if="failed" role="alert">
    {{ t('Actualisation impossible.', 'Refresh failed.') }} {{ freshness }}
    <button @click="$emit('retry')">{{ t('Réessayer', 'Retry') }}</button>
  </p>
  <template v-if="groups.length || !loading"
    ><p v-if="!groups.length">
      {{ t('Pour connaître la carte du jour, appelez le', 'For the current menu, call') }}
      <a :href="phone.href">{{ english ? phone.international : phone.national }}</a>.
    </p>
    <div
      v-if="groups.length > 1"
      ref="menuNav"
      class="menu-links"
      role="group"
      :aria-label="t('Rubriques de la carte', 'Menu sections')"
    >
      <a
        v-for="group in groups"
        :key="group.id"
        :href="'#' + group.id"
        :aria-controls="group.id"
        :aria-current="group.id === activeGroup ? 'location' : undefined"
        @click.prevent="selectGroup(group.id)"
        >{{ group.name }}</a
      >
    </div>
    <section v-for="group in groups" :key="group.id" class="menu-section">
      <h2 :id="group.id" tabindex="-1">{{ group.name }}</h2>
      <article v-for="item in group.dishes" :key="item.id">
        <strong>{{ item.title }}</strong>
        <span>{{ currency.format(item.price_cents / 100) }}</span>
        <p v-if="item.description">{{ item.description }}</p>
        <button
          v-if="hasPicture(item)"
          class="dish-photo"
          type="button"
          @click="enlarge(item)"
          :aria-label="t('Agrandir la photo de ', 'Enlarge photo of ') + item.title"
        >
          <img
            v-if="publishedPhoto(item)"
            :src="publishedPhoto(item)"
            loading="lazy"
            alt=""
            @error="missing.add(item.id)"
          />
          <Picture v-else :name="'dish-' + item.id" sizes="(max-width: 660px) 80px, 180px" />
        </button>
      </article>
    </section>
    <dialog
      ref="lightbox"
      class="lightbox"
      aria-labelledby="dish-label"
      @close="enlarged = undefined"
      @click.self="lightbox?.close()"
    >
      <template v-if="enlarged">
        <button autofocus @click="lightbox?.close()">{{ t('Fermer', 'Close') }} ×</button>
        <img v-if="publishedPhoto(enlarged)" :src="publishedPhoto(enlarged)" :alt="enlarged.title" />
        <Picture v-else :name="'dish-' + enlarged.id" sizes="90vw" :alt="enlarged.title" />
        <strong id="dish-label">{{ enlarged.title }}</strong>
      </template>
    </dialog>
  </template>
</template>
