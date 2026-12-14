<script setup lang="ts">
import { computed } from 'vue'
import { t } from '../publicLanguage'
import { timeLabel } from '../bookingLabels'
const props = defineProps<{ times: string[] }>()
const selected = defineModel<string>({ required: true })
const mealGroups = computed(() =>
  [
    { label: t('Midi', 'Lunch'), times: props.times.filter((time) => time < '17:00') },
    { label: t('Soir', 'Dinner'), times: props.times.filter((time) => time >= '17:00') },
  ].filter((group) => group.times.length),
)
</script>
<template>
  <fieldset v-for="group in mealGroups" :key="group.label" class="meal-group">
    <legend>{{ group.label }}</legend>
    <div class="choices">
      <label v-for="time in group.times" :key="time">
        <input v-model="selected" name="service_time" type="radio" :value="time" required />
        {{ timeLabel(time) }}
      </label>
    </div>
  </fieldset>
</template>
<style scoped>
.choices {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
}
.choices label {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-width: 5.5rem;
  padding: 0.75rem;
  border: 1px solid #bea995;
  border-radius: 0.65rem;
  background: #fff9ee;
  color: var(--color);
  cursor: pointer;
}
.choices label:has(:checked) {
  border-color: #98262b;
  background: #98262b;
  color: white;
}
.choices input {
  margin: 0;
  accent-color: #98262b;
}
.meal-group {
  background: #f2e5d4;
  border-radius: 1rem;
  margin: 0;
}
.meal-group legend {
  padding-inline: 0.45rem;
  font: 700 1.35rem Georgia;
}
</style>
