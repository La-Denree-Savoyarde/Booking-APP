export const origin = 'https://ladenreesavoyarde.fr'
export const brand = 'La Denrée Savoyarde'
export const address = '12 rue de l’Église'
export const pages = {
  home: {
    fr: ['/', 'Restaurant savoyard à Yvoire', 'Découvrez les fondues et spécialités au fromage de La Denrée Savoyarde, au cœur du village médiéval d’Yvoire, près du lac Léman. Accès, horaires et réservation.'],
    en: ['/en/', 'Savoyard restaurant in Yvoire', 'Enjoy fondue and Savoyard cheese specialities in the medieval village of Yvoire by Lake Geneva. Find directions, opening hours and reservations.'],
  },
  dishes: {
    fr: ['/plats/', 'Carte et fondues à Yvoire', 'Consultez la carte de La Denrée Savoyarde à Yvoire. Découvrez nos spécialités savoyardes, nos fondues, nos vins et nos bières locales.'],
    en: ['/en/menu/', 'Menu and fondue in Yvoire', 'Explore the menu at La Denrée Savoyarde in Yvoire, including Savoyard specialities, cheese fondue, wines and local beers.'],
  },
  booking: {
    fr: ['/reserver/', 'Réserver une table à Yvoire', 'Demandez une table à La Denrée Savoyarde, 12 rue de l’Église à Yvoire. Choisissez la date, le service et le nombre de personnes.'],
    en: ['/en/book/', 'Book a table in Yvoire', 'Request a table at La Denrée Savoyarde, 12 rue de l’Église in Yvoire. Choose your date, service and party size.'],
  },
}
export type Page = keyof typeof pages
export type Lang = 'fr' | 'en'
export const faq = {
  fr: [
    ['Où manger une fondue à Yvoire ?', 'La Denrée Savoyarde propose des fondues et des spécialités au fromage au cœur du village médiéval, au 12 rue de l’Église, près du lac Léman.'],
    ['Où consulter les horaires ?', 'La rubrique Accès et horaires indique les services de la semaine et les fermetures annoncées.'],
    ['Comment réserver une table ?', 'Choisissez votre date, votre service et le nombre de personnes dans le formulaire de réservation. Attendez la confirmation du restaurant avant de considérer la table comme réservée.'],
  ],
  en: [
    ['Where can I eat fondue in Yvoire?', 'La Denrée Savoyarde serves fondue and Savoyard cheese specialities at 12 rue de l’Église in the medieval village, near Lake Geneva.'],
    ['Where can I check opening hours?', 'The directions and hours section lists weekly services and announced closures.'],
    ['How do I book a table?', 'Choose your date, service and party size on the booking page. Please wait for the restaurant to confirm your request.'],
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
    image, logo: origin + '/icon-512.png', telephone: '+33607691513',
    address: { '@type': 'PostalAddress', streetAddress: address, postalCode: '74140', addressLocality: 'Yvoire', addressRegion: 'Haute-Savoie', addressCountry: 'FR' },
    geo: { '@type': 'GeoCoordinates', latitude: 46.370112, longitude: 6.327297 },
    servesCuisine: ['Savoyarde', 'Française'], hasMenu: origin + pages.dishes[lang][0],
    acceptsReservations: origin + pages.booking[lang][0],
  }
  const graph = [restaurant, { '@type': 'WebPage', url, name: title, description, inLanguage: lang, about: { '@id': restaurant['@id'] } }]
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
