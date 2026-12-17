import { t, english } from './publicLanguage'

export function timeLabel(time: string) {
  return english.value ? time : time.replace(/:00$/, ' h').replace(':', ' h ')
}
export function dateLabel(date: string, options: Intl.DateTimeFormatOptions = { dateStyle: 'full' }) {
  return new Intl.DateTimeFormat(t('fr', 'en'), { ...options, timeZone: 'UTC' }).format(
    new Date(date + 'T12:00:00Z'),
  )
}
export function guestLabel(count: number) {
  return count + ' ' + (count === 1 ? t('personne', 'guest') : t('personnes', 'guests'))
}
