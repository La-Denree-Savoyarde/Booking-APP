import { shallowRef } from 'vue'
import type { PublicSchedule } from '../../../packages/shared/api'
import type { MenuItem } from '../../../packages/shared/menuApi'

export type Snapshot = { items?: MenuItem[]; schedule?: PublicSchedule; updated?: number }
const raw = !import.meta.env.SSR && document.getElementById('public-data')?.textContent
const data: Snapshot = raw ? JSON.parse(raw) : {}
export const menu = shallowRef(data.items ?? [])
export const hours = shallowRef(data.schedule)
export const synced = { dishes: data.items && data.updated, home: data.schedule && data.updated }
