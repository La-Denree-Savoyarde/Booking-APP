export function calendarKeys(event: KeyboardEvent) {
  const delta: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
  if (!(event.key in delta) || !(event.target instanceof HTMLButtonElement)) return
  const days = [
    ...(event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button[data-day]'),
  ]
  const start = days.indexOf(event.target)
  if (start < 0) return
  event.preventDefault()
  const step = delta[event.key]
  for (let i = start + step; days[i]; i += Math.sign(step)) {
    if (!days[i].disabled) {
      days[i].focus()
      break
    }
  }
}
