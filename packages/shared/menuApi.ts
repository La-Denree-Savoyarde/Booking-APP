import { apiOrigin, request } from './api'
import { readMenuSection, sectionRecordName } from './menuSections'
import { sortItems } from './menuOrder'

export type MenuItemInput = {
  title: string
  price_cents: number
  is_visible: boolean
  description?: string
  display_order?: number
  customSection?: string
}

export type MenuItem = MenuItemInput & { id: string; photo_url?: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isMenuItem(value: unknown): value is MenuItem {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.trim().length > 0 &&
    typeof value.title === 'string' &&
    value.title.trim().length > 0 &&
    typeof value.price_cents === 'number' &&
    Number.isSafeInteger(value.price_cents) &&
    value.price_cents >= 0 &&
    typeof value.is_visible === 'boolean' &&
    (value.description === undefined || typeof value.description === 'string') &&
    (value.display_order === undefined || Number.isSafeInteger(value.display_order)) &&
    (value.photo_url == null || typeof value.photo_url === 'string') &&
    (value.customSection === undefined || typeof value.customSection === 'string')
  )
}

export function parseMenu(result: unknown): MenuItem[] {
  if (!isRecord(result)) throw new Error('Le serveur a renvoyé un format de carte inattendu.')

  const items = Object.values(result).flatMap((group: unknown) => {
    if (!Array.isArray(group) || !group.every(isMenuItem)) {
      throw new Error('Le serveur a renvoyé un format de carte inattendu.')
    }
    return group
  })
  if (new Set(items.map((item) => item.id)).size !== items.length) {
    throw new Error('Le serveur a renvoyé plusieurs entrées pour un même plat.')
  }
  return items
}

export async function listPublicMenu(signal?: AbortSignal) {
  const items = parseMenu(await request<unknown>('/menu', 'GET', undefined, true, signal))
  return sortItems(items.filter((item) => item.is_visible && !sectionRecordName(item)).map(readMenuSection))
}

export function publishedPhoto(item: MenuItem) {
  const url = item.photo_url
  if (typeof url === 'string' && /^\/?uploads\//.test(url)) {
    return apiOrigin + '/' + url.replace(/^\//, '')
  }
  return typeof url === 'string' && /^(https:\/\/|\/(?!\/))/.test(url) ? url : undefined
}
