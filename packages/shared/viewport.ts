const viewport = window.visualViewport
function updateViewport() {
  const editing = document.activeElement?.matches('input, textarea, [contenteditable=true]')
  document.documentElement.classList.toggle(
    'keyboard',
    !!editing && !!viewport && viewport.scale === 1 && innerHeight - viewport.height > 120,
  )
}
viewport?.addEventListener('resize', updateViewport)
document.addEventListener('focusin', updateViewport)
document.addEventListener('focusout', () => requestAnimationFrame(updateViewport))
