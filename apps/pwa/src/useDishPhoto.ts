import { computed, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'

export function useDishPhoto(busy: Ref<boolean>, error: Ref<string>) {
  const photo = ref('')
  const photoBusy = ref(false)
  const source = shallowRef<HTMLImageElement | ImageBitmap>()
  const zoom = ref(1)
  const horizontal = ref(50)
  const vertical = ref(50)
  let generation = 0
  function clearPhoto() {
    generation++
    if (source.value && 'close' in source.value) source.value.close()
    source.value = undefined
    photo.value = ''
    photoBusy.value = false
  }
  const previewCanvas = ref<HTMLCanvasElement>()
  const frame = computed(() => {
    const image = source.value
    if (!image) return
    const width = Math.min(image.width, image.height * 1.5) / zoom.value
    const height = width / 1.5
    return { width, height, dx: image.width - width, dy: image.height - height }
  })
  function resetCrop() {
    zoom.value = 1
    horizontal.value = vertical.value = 50
  }
  const clamp = (n: number) => Math.max(0, Math.min(100, n))
  let drag:
    { id: number; x: number; y: number; left: number; top: number; width: number; height: number } | undefined
  function startDrag(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0 || busy.value) return
    const target = e.currentTarget as HTMLCanvasElement
    target.setPointerCapture(e.pointerId)
    const { width, height } = target.getBoundingClientRect()
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      left: horizontal.value,
      top: vertical.value,
      width,
      height,
    }
  }
  function pan(e: PointerEvent) {
    const f = frame.value
    if (!drag || drag.id !== e.pointerId || !f || busy.value) return
    if (f.dx > 0)
      horizontal.value = clamp(drag.left - ((e.clientX - drag.x) * 100 * f.width) / (drag.width * f.dx))
    if (f.dy > 0)
      vertical.value = clamp(drag.top - ((e.clientY - drag.y) * 100 * f.height) / (drag.height * f.dy))
  }
  function crop(preview?: HTMLCanvasElement) {
    const image = source.value
    if (!image || !frame.value) return
    const { width, height } = frame.value
    const canvas = preview ?? document.createElement('canvas')
    const pixels = Math.max(1, Math.round(Math.min(preview ? 900 : 1200, width)))
    if (canvas.width !== pixels) canvas.width = pixels
    const heightPixels = Math.max(1, Math.round(pixels / 1.5))
    if (canvas.height !== heightPixels) canvas.height = heightPixels
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Recadrage impossible.')
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(
      image,
      ((image.width - width) * horizontal.value) / 100,
      ((image.height - height) * vertical.value) / 100,
      width,
      height,
      0,
      0,
      canvas.width,
      canvas.height,
    )
    return canvas
  }
  async function croppedJpeg() {
    if (!source.value) return
    const canvas = crop()
    if (!canvas) throw new Error('Recadrage impossible.')
    return new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Conversion JPEG impossible.'))),
        'image/jpeg',
        0.82,
      ),
    )
  }
  watch(
    [previewCanvas, frame, horizontal, vertical],
    ([canvas], _, cleanup) => {
      if (!canvas) return
      const id = requestAnimationFrame(() => crop(canvas))
      cleanup(() => cancelAnimationFrame(id))
    },
    { flush: 'post' },
  )
  onBeforeUnmount(clearPhoto)
  async function choosePhoto(event: Event) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    input.value = ''
    const id = ++generation
    photoBusy.value = true
    error.value = ''
    try {
      const image = await decodePhoto(file)
      if (id !== generation) {
        if ('close' in image) image.close()
        return
      }
      // Keep enough pixels for a 1200 px JPEG at maximum (3×) zoom.
      const scale = Math.max(
        Math.min(image.width / 3600, image.height / 2400),
        Math.max(image.width, image.height) / 8192,
      )
      let next: ImageBitmap | HTMLImageElement = image
      if (scale > 1 && typeof createImageBitmap === 'function') {
        next = await createImageBitmap(image, {
          resizeWidth: Math.round(image.width / scale),
          resizeHeight: Math.round(image.height / scale),
          resizeQuality: 'high',
        }).catch(() => image)
        if (image !== next && 'close' in image) image.close()
      }
      if (id !== generation) {
        if ('close' in next) next.close()
        return
      }
      if (source.value && 'close' in source.value) source.value.close()
      resetCrop()
      source.value = next
    } catch {
      if (id === generation) error.value = 'Photo illisible. Essayez une image JPEG ou PNG.'
    } finally {
      if (id === generation) photoBusy.value = false
    }
  }
  return {
    source,
    photo,
    photoBusy,
    previewCanvas,
    zoom,
    horizontal,
    vertical,
    startDrag,
    pan,
    endDrag: () => {
      drag = undefined
    },
    clamp,
    choosePhoto,
    croppedJpeg,
    resetCrop,
    clearPhoto,
  }
}

async function decodePhoto(file: File) {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file).catch(() => undefined)
    if (bitmap) return bitmap
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}
