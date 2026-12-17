export type BookingReceipt = {
  id: string
  confirmed: boolean
  date: string
  time: string
  guests: number
}

const parisHour = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Paris',
  hour: '2-digit',
  hourCycle: 'h23',
})

function stamp(date: Date) {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')
}

export function calendarFile(receipt: BookingReceipt, location: string, created = new Date()) {
  // All sittings occur after the Paris daylight-saving transition.
  const noon = new Date(receipt.date + 'T12:00:00Z')
  const offsetHours = Number(parisHour.format(noon)) - 12
  const start = Date.parse(receipt.date + 'T' + receipt.time.slice(0, 5) + ':00Z') - offsetHours * 3600000
  const escapedLocation = location
    .replace(/\\/g, '\\\\')
    .replace(/([,;])/g, '\\$1')
    .replace(/\r?\n/g, '\\n')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//La Denree Savoyarde//Reservations//FR',
    'BEGIN:VEVENT',
    'UID:' + encodeURIComponent(receipt.id) + '@ladenreesavoyarde.fr',
    'DTSTAMP:' + stamp(created),
    'DTSTART:' + stamp(new Date(start)),
    'SUMMARY:La Denrée Savoyarde',
    'LOCATION:' + escapedLocation,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
