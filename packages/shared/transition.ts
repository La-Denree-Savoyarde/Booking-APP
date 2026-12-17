export const allowMotion = () =>
  typeof matchMedia !== 'undefined' && !matchMedia('(prefers-reduced-motion: reduce)').matches

export function transition(change: () => void) {
  if (document.startViewTransition && allowMotion()) {
    document.startViewTransition(change)
  } else change()
}
