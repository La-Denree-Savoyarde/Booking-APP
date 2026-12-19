<script setup lang="ts">
import AppIcon from './AppIcon.vue'
import DishActions from './DishActions.vue'
import DishThumbnail from './DishThumbnail.vue'
import { publishedPhoto, type MenuItem } from '../../../../packages/shared/menuApi'

defineProps<{
  dishes: MenuItem[]
  pending: ReadonlyMap<string, Promise<void>>
  disabled: boolean
  canReorder: boolean
  formatPrice: Intl.NumberFormat
}>()
defineEmits<{
  edit: [MenuItem]
  move: [MenuItem, -1 | 1]
  remove: [MenuItem]
  toggle: [MenuItem]
}>()
</script>
<template>
  <div class="box">
    <div
      v-for="(item, index) in dishes"
      :key="item.id"
      v-memo="[item, item.is_visible, pending.has(item.id), disabled, canReorder, index, dishes.length]"
      class="row line"
      :class="{ saving: pending.has(item.id) }"
    >
      <button
        class="plain row grow dish"
        :disabled="disabled || pending.has(item.id)"
        :aria-label="'Modifier ' + item.title"
        @click="$emit('edit', item)"
      >
        <DishThumbnail v-if="publishedPhoto(item)" :item="item" :src="publishedPhoto(item)!" />
        <span v-else class="placeholder"><AppIcon name="image-plus" /></span>
        <span class="grow"
          >{{ item.title }}<small>{{ item.description }}</small
          >{{ formatPrice.format(item.price_cents / 100) }}</span
        >
      </button>
      <button
        class="plain toggle"
        role="switch"
        :aria-label="'Afficher ' + item.title + ' sur le site'"
        :aria-checked="pending.has(item.id) ? !item.is_visible : item.is_visible"
        :aria-busy="pending.has(item.id) || undefined"
        :aria-disabled="pending.has(item.id) || undefined"
        :disabled="disabled"
        @click="$emit('toggle', item)"
      >
        <span></span>{{ pending.has(item.id) ? 'Envoi…' : item.is_visible ? 'Visible' : 'Masqué' }}
      </button>
      <DishActions
        :name="item.title"
        :disabled="disabled || pending.has(item.id)"
        :can-raise="canReorder && index > 0"
        :can-lower="canReorder && index < dishes.length - 1"
        @edit="$emit('edit', item)"
        @move="$emit('move', item, $event)"
        @remove="$emit('remove', item)"
      />
    </div>
  </div>
</template>
<style scoped>
.admin .line {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 4.5rem var(--control-height);
  column-gap: 4px;
}
.admin .dish {
  padding: 0;
  overflow-wrap: anywhere;
}
@media (max-width: 380px) {
  .admin .line {
    padding-inline: 6px;
  }
  .admin .dish {
    flex-wrap: wrap;
    gap: 6px;
  }
  .admin .dish .grow {
    min-width: min(100%, 5rem);
  }
}
.dish .thumbnail,
.placeholder {
  flex: none;
  width: 54px;
  height: 58px;
  object-fit: cover;
  border-radius: 10px;
  background: var(--mint);
  display: grid;
  place-items: center;
}
.admin .toggle {
  /* Keep the same row height for Visible, Envoi… and Masqué across system fonts. */
  padding-inline: 0;
  white-space: nowrap;
  font-size: 0.8rem;
}
.admin .line.saving button {
  cursor: progress;
  opacity: 1;
}
.toggle span {
  display: block;
  width: 44px;
  padding: 3px;
  border-radius: 20px;
  background: #657872;
  margin: 0 auto 0.25rem;
  transition: background var(--motion-fast);
}
.toggle span::before {
  content: '';
  display: block;
  width: 19px;
  height: 19px;
  background: white;
  border-radius: 100%;
  transition: transform var(--motion-slide) var(--motion-spring);
}
.toggle:active span::before {
  transform: scaleX(1.28) scaleY(0.88);
  transform-origin: left;
}
.toggle[aria-checked='true'] span {
  background: #13765d;
}
.toggle[aria-checked='true'] span::before {
  transform: translateX(19px);
}
.toggle[aria-checked='true']:active span::before {
  transform-origin: right;
  transform: translateX(19px) scaleX(1.28) scaleY(0.88);
}
</style>
