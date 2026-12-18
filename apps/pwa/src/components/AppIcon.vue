<script setup lang="ts">
import Icon from '../../../../packages/shared/Icon.vue'
import {
  addOutline,
  calendarClearOutline,
  calendarOutline,
  chevronBackOutline,
  chevronDownOutline,
  chevronForwardOutline,
  closeOutline,
  imageOutline,
  searchOutline,
  ellipsisHorizontal,
  personOutline,
  restaurantOutline,
  timeOutline,
} from 'ionicons/icons'

const icons = {
  calendar: calendarOutline,
  'calendar-days': calendarOutline,
  'calendar-range': calendarClearOutline,
  utensils: restaurantOutline,
  clock: timeOutline,
  user: personOutline,
  'chevron-left': chevronBackOutline,
  'chevron-right': chevronForwardOutline,
  'chevron-down': chevronDownOutline,
  plus: addOutline,
  search: searchOutline,
  more: ellipsisHorizontal,
  x: closeOutline,
  'image-plus': imageOutline,
}
defineProps<{ name: keyof typeof icons }>()
</script>

<template>
  <Icon class="app-icon" :icon="icons[name]" aria-hidden="true" />
</template>

<style scoped>
.app-icon {
  width: 19px;
  height: 19px;
  flex: none;
}
</style>
