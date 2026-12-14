import { computed, ref, type Ref } from 'vue'
import { categories, categoryOf, customSectionKey } from '../../../packages/shared/menuOrder'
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
  const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const filteredItems = computed(() => {
    const query = normalize(search.value.trim())
    return (items.value ?? []).filter(
      (item) =>
        (visibility.value === 'all' || item.is_visible === (visibility.value === 'visible')) &&
        (!rubric.value || (categoryOf(item) ?? 'À classer') === rubric.value) &&
        normalize(item.title + ' ' + (item.description ?? '')).includes(query),
    )
  })

  const groups = computed(() =>
    [...sectionOptions.value, { key: undefined, name: 'À classer' }]
      .map(({ key, name }) => ({
        category: key,
        label: name,
        entries: filteredItems.value.filter((item) => categoryOf(item) === key),
      }))
      .filter((group) => group.entries.length),
  )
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
