import type { MenuItem } from './menuApi'

// Convention partagée dans display_order. Les autres valeurs restent intactes.
export const categories = ['Entrées', 'Plats', 'Accompagnements', 'Desserts'] as const
export type Category = typeof categories[number]
const base = 100_000_000
const width = 1_000_000
const startOf = (category: Category) => base + categories.indexOf(category) * width

export function categoryOf(item: MenuItem): Category | undefined {
  const rank = item.display_order
  if (rank === undefined || !Number.isInteger(rank)) return undefined
  return categories[Math.floor((rank - base) / width)]
}

export function nextOrder(category: Category, items: MenuItem[]) {
  const start = startOf(category)
  const next = items.reduce((rank, item) =>
    categoryOf(item) === category ? Math.max(rank, item.display_order! + 1) : rank, start)
  if (next >= start + width) throw new Error('Cette rubrique n’a plus de place disponible.')
  return next
}

// Les éléments arrivent dans l’ordre de l’API (rang puis date de création).
export function moveOrders(items: MenuItem[], id: string, delta: -1 | 1) {
  const item = items.find(entry => entry.id === id)
  const category = item && categoryOf(item)
  if (!category) return []
  const group = items.filter(entry => categoryOf(entry) === category)
  const index = group.findIndex(entry => entry.id === id)
  const target = index + delta
  if (!group[target]) return []
  const ranks = group.map(entry => entry.display_order!)
  const duplicates = new Set(ranks).size !== ranks.length
  if (group.length > width) throw new Error('Trop de plats dans cette rubrique.')
  const moved = group.splice(index, 1)[0]
  group.splice(target, 0, moved)
  return group.map((entry, position) => ({
    entry,
    order: duplicates ? startOf(category) + position : ranks[position],
  })).filter(change => change.order !== change.entry.display_order)
}
