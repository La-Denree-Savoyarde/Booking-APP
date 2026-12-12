<script setup lang="ts">
import Icon from '../../../../packages/shared/Icon.vue'
import {
  addOutline, arrowBackOutline, calendarClearOutline, calendarOutline, chevronBackOutline,
  chevronDownOutline, chevronForwardOutline, closeOutline, imageOutline, personOutline,
  restaurantOutline, timeOutline, trashOutline,
} from 'ionicons/icons'

const icons = {
  calendar: calendarOutline,
  'calendar-days': calendarOutline,
  'calendar-range': calendarClearOutline,
  'calendar-off': calendarClearOutline,
  utensils: restaurantOutline,
  clock: timeOutline,
  user: personOutline,
  'chevron-left': chevronBackOutline,
  'chevron-right': chevronForwardOutline,
  'chevron-down': chevronDownOutline,
  'arrow-left': arrowBackOutline,
  plus: addOutline,
  x: closeOutline,
  'image-plus': imageOutline,
  'trash-2': trashOutline,
}
defineProps<{ name: keyof typeof icons }>()
</script>

<template>
  <Icon class="app-icon" :icon="icons[name]" aria-hidden="true" />
</template>

<style scoped>
.app-icon { width: 19px; height: 19px; flex: none; }
</style>
