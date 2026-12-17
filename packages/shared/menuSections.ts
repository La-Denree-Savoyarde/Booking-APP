import type { MenuItem, MenuItemInput } from './menuApi'
import { isCustomSectionOrder } from './menuOrder'

const sectionRecord = '[LDS:menu-section:v1]'
const sectionPrefix = sectionRecord + ' '
const sectionRecordOrder = -2_147_483_648
export const sectionNameLimit = 80
const descriptionLimit = 1000

export const cleanSectionName = (name: string) => name.normalize('NFC').trim().replace(/\s+/g, ' ')
export const validSectionName = (name: string) =>
  name.length > 0 && [...name].length <= sectionNameLimit && !/\p{Cc}/u.test(name)

// Empty sections use a hidden record. Public dishes carry the section name so
// they can be grouped from the public menu response alone.
export function sectionRecordInput(name: string): MenuItemInput {
  return {
    title: name,
    description: sectionRecord,
    price_cents: 1,
    is_visible: false,
    display_order: sectionRecordOrder,
  }
}

export function sectionRecordName(item: MenuItem) {
  if (
    item.display_order === sectionRecordOrder &&
    item.price_cents === 1 &&
    item.description === sectionRecord
  ) {
    const name = cleanSectionName(item.title)
    if (validSectionName(name)) return name
  }
}

export function readMenuSection(item: MenuItem): MenuItem {
  if (!isCustomSectionOrder(item.display_order) || !item.description?.startsWith(sectionPrefix)) return item
  const separator = item.description.indexOf('\n')
  if (separator < 0) return item
  const name = item.description.slice(sectionPrefix.length, separator)
  if (!validSectionName(name) || name !== cleanSectionName(name)) return item
  return { ...item, description: item.description.slice(separator + 1), customSection: name }
}

export function writeMenuSection({ customSection, ...item }: MenuItemInput) {
  if (!customSection) return item
  const description = sectionPrefix + customSection + '\n' + (item.description ?? '')
  if ([...description].length > descriptionLimit) {
    throw new Error('Raccourcissez la description pour enregistrer ce plat dans la rubrique personnalisée.')
  }
  return { ...item, description }
}

export function customDescriptionLimit(section?: string) {
  return section ? descriptionLimit - [...(sectionPrefix + section + '\n')].length : descriptionLimit
}
