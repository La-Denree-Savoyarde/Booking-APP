import { computed, onMounted, onUnmounted, ref, watch, type Ref } from 'vue'
import { getSchedule, type PublicSchedule } from '../../../packages/shared/api'
import { monthStart, restaurantToday } from '../../../packages/shared/dates'
import { useMinuteClock } from '../../../packages/shared/useMinuteClock'
import { availability } from './availability'

export function useBookingAvailability(cancellation: Ref<string>) {
  const schedule = ref<PublicSchedule>()
  const scheduleFailed = ref(false)
  const calendarMonth = ref(monthStart(restaurantToday()))
  let pending: AbortController | undefined
  const { now, refreshClock } = useMinuteClock(Date.now(), !cancellation.value)
  watch(
    () => monthStart(restaurantToday(now.value)),
    (current) => {
      if (calendarMonth.value < current) calendarMonth.value = current
    },
  )
  async function fetchHours() {
    pending?.abort()
    const controller = new AbortController()
    pending = controller
    scheduleFailed.value = false
    try {
      const data = await getSchedule(controller.signal)
      if (controller.signal.aborted) return
      refreshClock()
      schedule.value = data
      const first = dates.value.first
      if (first && calendarMonth.value < monthStart(first)) calendarMonth.value = monthStart(first)
    } catch {
      if (!controller.signal.aborted) scheduleFailed.value = true
    }
  }
  function retryHours() {
    if (scheduleFailed.value) void fetchHours()
  }
  onMounted(() => {
    if (cancellation.value) return
    void fetchHours()
    window.addEventListener('online', retryHours)
  })
  onUnmounted(() => {
    pending?.abort()
    window.removeEventListener('online', retryHours)
  })
  const dates = computed(() => availability(schedule.value, now.value))
  const servicesFor = (date: string) => dates.value.times(date)

  return { schedule, scheduleFailed, calendarMonth, dates, servicesFor, fetchHours, refreshClock }
}
