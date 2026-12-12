import { address, coordinates, email, phone, postalCode, town } from './contact'
export const origin = 'https://ladenreesavoyarde.fr'
export const brand = 'La Denrée Savoyarde'
export const pages = {
  home: {
    fr: ['/', 'Bar à fondue et restaurant savoyard à Yvoire', 'On se retrouve autour d’un caquelon à La Denrée Savoyarde, à Yvoire. Fondues suisses et savoyardes de février à octobre et pendant les vacances de Noël.'],
    en: ['/en/', 'Fondue bar and Savoyard restaurant in Yvoire', 'Share Swiss and Savoyard fondue at La Denrée Savoyarde in Yvoire. Open from February to October and during the Christmas holidays.'],
  },
  dishes: {
    fr: ['/plats/', 'Carte du restaurant à Yvoire', 'Consultez la carte et les prix de La Denrée Savoyarde à Yvoire. Fondues suisses et savoyardes, spécialités au fromage, vins et bières locales.'],
    en: ['/en/menu/', 'Restaurant menu in Yvoire', 'See the menu and prices at La Denrée Savoyarde in Yvoire. Swiss and Savoyard fondue, cheese specialities, wines and local beers.'],
  },
  booking: {
    fr: ['/reserver/', 'Réserver une table à Yvoire', `Demandez une table à La Denrée Savoyarde, ${address} à Yvoire. Choisissez la date, le service et le nombre de personnes.`],
    en: ['/en/book/', 'Book a table in Yvoire', `Request a table at La Denrée Savoyarde, ${address} in Yvoire. Choose your date, service and party size.`],
  },
  legal: {
    fr: ['/mentions-legales/', 'Mentions légales', 'Coordonnées du restaurant La Denrée Savoyarde à Yvoire.'],
    en: ['/en/legal-notice/', 'Legal notice', 'Contact details for La Denrée Savoyarde in Yvoire.'],
  },
  privacy: {
    fr: ['/confidentialite/', 'Confidentialité', 'Utilisation des données pour les demandes de réservation.'],
    en: ['/en/privacy/', 'Privacy', 'How personal information is used for booking requests.'],
  },
}
export type Page = keyof typeof pages
export type Lang = 'fr' | 'en'
export const bookingCopy = {
  fr: {
    heading: 'On vous garde une table ?',
    intro: `On vous attend au ${address}, à Yvoire. Dites-nous combien vous serez, puis choisissez votre date et votre service.`,
    confirmation: 'Votre table est réservée dès que l’équipe vous confirme la demande.',
    conditions: 'Aucun paiement en ligne. Pour annuler, utilisez le lien dans l’e-mail de réservation ou appelez le restaurant.',
  },
  en: {
    heading: 'Shall we save you a table?',
    intro: `We’ll see you at ${address} in Yvoire. Tell us how many of you are coming, then choose a date and a sitting.`,
    confirmation: 'Your table is booked once our team confirms your request.',
    conditions: 'No online payment. To cancel, use the link in your booking email or call the restaurant.',
  },
}
export const faq = {
  fr: [
    ['Où manger une fondue à Yvoire ?', `La Denrée Savoyarde propose des fondues et des spécialités au fromage au cœur du village médiéval, au ${address}, près du lac Léman.`],
    ['Où consulter les horaires ?', 'La rubrique Accès et horaires indique les services de la semaine et les fermetures annoncées.'],
    ['Comment réserver une table ?', 'Choisissez votre date, votre service et le nombre de personnes dans le formulaire de réservation. ' + bookingCopy.fr.confirmation],
  ],
  en: [
    ['Where can I eat fondue in Yvoire?', `La Denrée Savoyarde serves fondue and Savoyard cheese specialities at ${address} in the medieval village, near Lake Geneva.`],
    ['Where can I check opening hours?', 'The directions and hours section lists weekly services and announced closures.'],
    ['How do I book a table?', 'Choose your date, service and party size on the booking page. ' + bookingCopy.en.confirmation],
  ],
}
export function head(page: Page | 'cancel', lang: Lang) {
  if (page === 'cancel') return '<title>La Denrée Savoyarde</title><meta name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer">'
  const [path, label, description] = pages[page][lang]
  const title = label + ' | ' + brand
  const url = origin + path
  const image = origin + '/icon-512.png'
  const restaurant = {
    '@type': 'Restaurant', '@id': origin + '/#restaurant', name: brand, url: origin + '/',
    image, logo: origin + '/icon-512.png', telephone: phone.e164, email,
    address: { '@type': 'PostalAddress', streetAddress: address, postalCode, addressLocality: town, addressRegion: 'Haute-Savoie', addressCountry: 'FR' },
    geo: { '@type': 'GeoCoordinates', ...coordinates },
    servesCuisine: ['Savoyarde', 'Française'], hasMenu: origin + pages.dishes[lang][0],
    acceptsReservations: origin + pages.booking[lang][0],
  }
  const publisher = {
    '@type': 'Organization', '@id': origin + '/#publisher', name: 'La Perche',
    url: origin + pages.legal[lang][0], email, telephone: phone.e164, logo: restaurant.logo,
    contactPoint: { '@type': 'ContactPoint', contactType: 'reservations', telephone: phone.e164, email },
  }
  const webPage = {
    '@type': 'WebPage', '@id': url,
    url, name: title, description, inLanguage: lang,
    about: { '@id': restaurant['@id'] }, publisher: { '@id': publisher['@id'] },
  }
  const questions = {
    '@type': 'FAQPage', '@id': url + '#faq', isPartOf: { '@id': url },
    mainEntity: faq[lang].map(([question, answer]) => ({
      '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer },
    })),
  }
  const graph = [restaurant, webPage, publisher, ...(page === 'home' ? [questions] : [])]
  return `<title>${title}</title>
<meta name="description" content="${description}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="fr" href="${origin + pages[page].fr[0]}">
<link rel="alternate" hreflang="en" href="${origin + pages[page].en[0]}">
<link rel="alternate" hreflang="x-default" href="${origin + pages[page].fr[0]}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${brand}">
<meta property="og:locale" content="${lang === 'fr' ? 'fr_FR' : 'en_GB'}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image}"><meta property="og:image:alt" content="${brand}">
<meta name="twitter:card" content="summary">
<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@graph':graph}).replaceAll('<','\\u003c')}</script>`
}
