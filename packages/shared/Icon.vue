<script setup lang="ts">
import { computed } from 'vue'
const props = defineProps<{ icon: string }>()
// Outline icons normally inherit these two rules from Ionic's shadow DOM.
const glyph = computed(() =>
  props.icon
    .replace("class='ionicon'", "fill='black'")
    .replaceAll(
      "class='ionicon-fill-none ionicon-stroke-width'",
      "fill='none' stroke='black' stroke-width='32'",
    ),
)
</script>
<template>
  <span aria-hidden="true" class="symbol" :style="{ '--glyph': 'url(&quot;' + glyph + '&quot;)' }" />
</template>
<style scoped>
.symbol {
  display: inline-block;
  width: 1em;
  height: 1em;
  background: currentColor;
  -webkit-mask: var(--glyph) center / contain no-repeat;
  mask: var(--glyph) center / contain no-repeat;
}
</style>
