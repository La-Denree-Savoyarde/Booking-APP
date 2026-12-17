// Enter a French national number here, including the leading zero.
const number = '0607691513'
const national = number.match(/../g)!.join(' ')
const e164 = '+33' + number.slice(1)
export const phone = { national, international: '+33 ' + national.slice(1), e164, href: 'tel:' + e164 }

export const address = '36 rue de l’Église'
export const postalCode = '74140'
export const town = 'Yvoire'
export const locality = postalCode + ' ' + town
export const visitingAddress = address + ', ' + locality + ', France'
export const email = 'contact@ladenreesavoyarde.fr'
export const coordinates = { latitude: 46.37015, longitude: 6.327449 }
export const directions =
  'https://www.google.com/maps/dir/?api=1&destination=' +
  encodeURIComponent([coordinates.latitude, coordinates.longitude].join(','))
