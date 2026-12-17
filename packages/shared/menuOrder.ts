import type { MenuItem } from './menuApi'

// Convention partagée dans display_order. Les autres valeurs restent intactes.
export const categories = [
  'Entrées',
  'Les fondues',
  'Les spécialités franco-suisses',
  'Accompagnements',
  'Desserts',
] as const
export type Category = (typeof categories)[number]
const base = 100_000_000
const width = 1_000_000
const customStart = 105_000_000
// Keep stored rank ranges independent of the order in which sections appear.
const rankBands: Record<Category, number> = {
  Entrées: 0,
  'Les spécialités franco-suisses': 1,
  Accompagnements: 2,
  Desserts: 3,
  'Les fondues': 4,
}
const startOf = (key: string) => {
  const category = categories.find((category) => category === key)
  return category ? base + rankBands[category] * width : customStart
}

export const customSectionKey = (name: string) => 'custom:' + name.normalize('NFC').toLowerCase()
export const isCustomSectionOrder = (order: number | undefined) =>
  order !== undefined && order >= customStart && order < customStart + width

export function categoryOf(item: MenuItem): string | undefined {
  if (item.customSection) return customSectionKey(item.customSection)
  const rank = item.display_order
  if (rank === undefined || !Number.isInteger(rank)) return undefined
  const band = Math.floor((rank - base) / width)
  return categories.find((category) => rankBands[category] === band)
}

export function sortItems(items: readonly MenuItem[]) {
  return [...items].sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
}

// Ranks order the dishes inside each section. The section order is independent of the rank bands.
export function groupMenu(
  items: readonly MenuItem[],
  sections: { key: string; name: string }[] = categories.map((key) => ({ key, name: key })),
  other = 'Autres propositions',
) {
  const names = new Map<string | undefined, string>(sections.map(({ key, name }) => [key, name]))
  const bySection = new Map<string | undefined, MenuItem[]>()
  for (const item of items) {
    const key = categoryOf(item)
    if (item.customSection && !names.has(key)) names.set(key, item.customSection)
    const dishes = bySection.get(key) ?? []
    dishes.push(item)
    bySection.set(key, dishes)
  }
  names.set(undefined, other)
  return [...names]
    .map(([category, name], index) => ({
      id: 'menu-section-' + index,
      category,
      name,
      dishes: bySection.get(category) ?? [],
    }))
    .filter((group) => group.dishes.length)
}

export function nextOrder(category: string, items: MenuItem[]) {
  const start = startOf(category)
  const next = items.reduce(
    (rank, item) =>
      categoryOf(item) === category ? Math.max(rank, (item.display_order ?? start - 1) + 1) : rank,
    start,
  )
  if (next >= start + width) throw new Error('Cette rubrique n’a plus de place disponible.')
  return next
}

// Les éléments arrivent dans l’ordre de l’API (rang puis date de création).
export function moveOrders(items: MenuItem[], id: string, delta: -1 | 1) {
  const item = items.find((entry) => entry.id === id)
  const category = item && categoryOf(item)
  if (!category) return []
  const group = items.filter((entry) => categoryOf(entry) === category)
  const index = group.findIndex((entry) => entry.id === id)
  const target = index + delta
  if (!group[target]) return []
  const start = startOf(category)
  const ranks = group.map((entry) => entry.display_order ?? start)
  const duplicates = new Set(ranks).size !== ranks.length
  if (group.length > width) throw new Error('Trop de plats dans cette rubrique.')
  const moved = group.splice(index, 1)[0]
  group.splice(target, 0, moved)
  return group
    .map((entry, position) => ({
      entry,
      order: duplicates ? start + position : ranks[position],
    }))
    .filter((change) => change.order !== change.entry.display_order)
}
