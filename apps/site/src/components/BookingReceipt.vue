<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { directions, visitingAddress as location } from '../contact'
import { calendarFile, type BookingReceipt } from '../bookingCalendar'
import { dateLabel, timeLabel, guestLabel } from '../bookingLabels'
import { t } from '../publicLanguage'
import BookingFeedback from '../../../../packages/shared/BookingFeedback.vue'
const props = defineProps<{ receipt: BookingReceipt }>()
const receiptHeading = ref<HTMLElement>()
const nativeShare = ref(typeof navigator !== 'undefined' && typeof navigator.share === 'function')
const copyState = ref<'idle' | 'copied' | 'manual'>('idle')
const shareText = computed(() =>
  props.receipt?.confirmed
    ? [
        'La Denrée Savoyarde',
        dateLabel(props.receipt.date) + ' · ' + timeLabel(props.receipt.time) + ' (Yvoire)',
        location,
        directions,
      ].join('\n')
    : '',
)
async function shareDetails() {
  if (!shareText.value) return
  if (nativeShare.value) {
    try {
      await navigator.share({ text: shareText.value })
      return
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
      nativeShare.value = false
    }
  }
  try {
    await navigator.clipboard.writeText(shareText.value)
    copyState.value = 'copied'
  } catch {
    copyState.value = 'manual'
  }
}
const calendarHref = computed(() =>
  props.receipt?.confirmed
    ? 'data:text/calendar;charset=utf-8,' + encodeURIComponent(calendarFile(props.receipt, location))
    : undefined,
)
onMounted(() => receiptHeading.value?.focus())
</script>
<template>
  <section class="receipt">
    <p class="receipt-brand">La Denrée Savoyarde · Yvoire</p>
    <h1 ref="receiptHeading" tabindex="-1">
      <BookingFeedback v-if="receipt.confirmed" />
      {{
        receipt.confirmed ? t('Table confirmée', 'Table confirmed') : t('Demande reçue', 'Request received')
      }}
    </h1>
    <p>
      {{
        receipt.confirmed
          ? t('Nous vous attendons au restaurant.', 'We look forward to seeing you.')
          : t(
              'Le restaurant doit encore confirmer votre table.',
              'The restaurant still needs to confirm your table.',
            )
      }}
    </p>
    <div class="receipt-details">
      <strong>{{ dateLabel(receipt.date) }}</strong>
      <span>{{ timeLabel(receipt.time) }} · {{ guestLabel(receipt.guests) }}</span>
      <address>{{ location }}</address>
    </div>
    <div class="receipt-actions">
      <a v-if="calendarHref" :href="calendarHref" download="la-denree-savoyarde.ics">{{
        t('Ajouter à mon calendrier', 'Add to my calendar')
      }}</a>
      <a :href="directions" target="_blank" rel="noopener noreferrer">{{
        t('Itinéraire', 'Get directions')
      }}</a>
      <button v-if="receipt.confirmed" type="button" @click="shareDetails">
        {{
          nativeShare ? t('Partager les détails', 'Share details') : t('Copier les détails', 'Copy details')
        }}
      </button>
    </div>
    <div v-if="receipt.confirmed">
      <p v-if="copyState === 'copied'" role="status">{{ t('Détails copiés.', 'Details copied.') }}</p>
      <label v-if="copyState === 'manual'"
        >{{ t('Sélectionnez le texte à copier', 'Select the text to copy') }}
        <textarea
          readonly
          rows="5"
          :value="shareText"
          @focus="($event.target as HTMLTextAreaElement).select()"
        ></textarea>
      </label>
    </div>
  </section>
</template>
<style scoped>
.receipt {
  margin-block: 2rem;
  padding: clamp(1.4rem, 5vw, 2.5rem);
  background: #fffaf1;
  border: 1px solid #d7c4aa;
  border-top: 5px solid #912521;
}
.receipt h1 {
  margin: 1rem 0;
  font-style: italic;
  line-height: 1;
}
.receipt-brand {
  letter-spacing: 0.08em;
  font-size: 0.8rem;
  text-transform: uppercase;
}
.receipt-details {
  display: grid;
  gap: 0.6rem;
  border-block: 1px dashed #b7a18c;
  padding: 1.2rem 0;
  margin: 1.5rem 0 0.8rem;
}
.receipt-details strong {
  font:
    1.45rem Georgia,
    serif;
}
.receipt-details address {
  font-style: normal;
}
.receipt-actions {
  display: flex;
  flex-wrap: wrap;
  column-gap: 1.25rem;
}
.receipt-actions :is(a, button) {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: #912521;
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 0.2em;
  cursor: pointer;
}
@media (max-width: 32rem) {
  .receipt-actions {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
