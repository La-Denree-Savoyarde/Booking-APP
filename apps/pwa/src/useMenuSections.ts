import { computed, ref, type Ref } from 'vue'
import { categories, categoryOf, customSectionKey, groupMenu } from '../../../packages/shared/menuOrder'
import { normalizeSearch } from '../../../packages/shared/search'
import type { MenuItem } from './menuApi'

export function useMenuSections(items: Ref<MenuItem[] | undefined>) {
  const customSections = ref(new Map<string, string>())
  const sectionOptions = computed(() => [
    ...categories.map((name) => ({ key: name, name })),
    ...[...customSections.value].map(([key, name]) => ({ key, name })),
  ])
  const rubric = ref('')
  const search = ref('')
  const visibility = ref('all')
  // Dish edits replace the object. Visibility changes keep the same text index.
  const keys = new WeakMap<MenuItem, string>()
  const indexed = computed(() =>
    (items.value ?? []).map((item) => {
      let text = keys.get(item)
      if (text === undefined) {
        text = normalizeSearch(item.title + ' ' + (item.description ?? ''))
        keys.set(item, text)
      }
      return { item, text }
    }),
  )
  const filteredItems = computed(() => {
    const query = normalizeSearch(search.value.trim())
    return indexed.value
      .filter(
        ({ item, text }) =>
          (visibility.value === 'all' || item.is_visible === (visibility.value === 'visible')) &&
          (!rubric.value || (categoryOf(item) ?? 'À classer') === rubric.value) &&
          text.includes(query),
      )
      .map(({ item }) => item)
  })

  const groups = computed(() => groupMenu(filteredItems.value, sectionOptions.value, 'À classer'))
  function uniqueSectionKey(name: string) {
    const key = customSectionKey(name)
    const usedNames = [
      ...sectionOptions.value.map((option) => option.name),
      'À classer',
      'Autres propositions',
    ]
    if (usedNames.some((used) => customSectionKey(used) === key)) {
      throw new Error('Une rubrique porte déjà ce nom.')
    }
    return key
  }
  return { customSections, sectionOptions, groups, rubric, visibility, search, uniqueSectionKey }
}
