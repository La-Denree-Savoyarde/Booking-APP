<script lang="ts">
import type { MenuItem } from '../menuApi'

// Keep a single small surface per loaded dish, released with the authenticated menu.
const previews = new WeakMap<MenuItem, HTMLCanvasElement>()
</script>
<script setup lang="ts">
import { ref, shallowRef, watch, watchPostEffect } from 'vue'
import { whenIdle } from '../idle'

const props = defineProps<{ item: MenuItem; src: string }>()
const holder = ref<HTMLElement>()
const preview = shallowRef<HTMLCanvasElement>()
let cancel: (() => void) | undefined

watch(
  () => props.item,
  (item, _, cleanup) => {
    preview.value = previews.get(item)
    cleanup(() => cancel?.())
  },
  { immediate: true },
)
watchPostEffect((cleanup) => {
  const canvas = preview.value
  if (!holder.value || !canvas) return
  holder.value.replaceChildren(canvas)
  // Filtering a dish out should retain only its thumbnail, never the detached row.
  cleanup(() => canvas.remove())
})

function loaded(event: Event) {
  const image = event.currentTarget as HTMLImageElement
  const { naturalWidth: w, naturalHeight: h } = image
  if (Math.max(w, h) <= 384) return
  cancel?.()
  cancel = whenIdle(() => {
    if (!image.complete || !image.naturalWidth) return
    // Display the 54 × 58 cover crop at 3x. No pixel readback or export is needed,
    // including for photos hosted on a separate API origin.
    const canvas = document.createElement('canvas')
    canvas.width = 162
    canvas.height = 174
    const scale = Math.min(w / canvas.width, h / canvas.height)
    const width = canvas.width * scale
    const height = canvas.height * scale
    const context = canvas.getContext('2d')
    if (!context) return
    context.drawImage(
      image,
      (w - width) / 2,
      (h - height) / 2,
      width,
      height,
      0,
      0,
      canvas.width,
      canvas.height,
    )
    previews.set(props.item, canvas)
    preview.value = canvas
  })
}
</script>
<template>
  <span class="thumbnail" aria-hidden="true">
    <span v-if="preview" ref="holder"></span>
    <img v-else :src="src" alt="" width="54" height="58" loading="lazy" decoding="async" @load="loaded" />
  </span>
</template>
<style scoped>
.thumbnail {
  overflow: hidden;
}
.thumbnail img,
.thumbnail :deep(canvas) {
  display: block;
  width: 54px;
  height: 58px;
  object-fit: cover;
}
</style>
