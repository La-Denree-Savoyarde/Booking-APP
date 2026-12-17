import { address, coordinates, email, phone, postalCode, town } from './contact'
export const origin = 'https://ladenreesavoyarde.fr'
export const brand = 'La Denrée Savoyarde'
export const pages = {
  faq: {
    fr: [
      '/faq/',
      'Questions fréquentes sur le restaurant à Yvoire',
      'Préparez votre visite à La Denrée Savoyarde à Yvoire. Retrouvez les réponses sur les fondues, les réservations, les horaires et l’accès au restaurant.',
    ],
    en: [
      '/en/faq/',
      'Frequently asked questions about our restaurant in Yvoire',
      'Plan your visit to La Denrée Savoyarde in Yvoire. Find answers about fondue, table bookings, opening hours and directions.',
    ],
  },
  home: {
    fr: [
      '/',
      'Bar à fondue et restaurant savoyard à Yvoire',
      'On se retrouve autour d’un caquelon à La Denrée Savoyarde, à Yvoire. Fondues suisses et savoyardes de février à octobre et pendant les vacances de Noël.',
    ],
    en: [
      '/en/',
      'Fondue bar and Savoyard restaurant in Yvoire',
      'Share Swiss and Savoyard fondue at La Denrée Savoyarde in Yvoire. Open from February to October and during the Christmas holidays.',
    ],
  },
  dishes: {
    fr: [
      '/plats/',
      'Carte du restaurant à Yvoire',
      'Consultez la carte et les prix de La Denrée Savoyarde à Yvoire. Fondues suisses et savoyardes, spécialités au fromage, vins et bières locales.',
    ],
    en: [
      '/en/menu/',
      'Restaurant menu in Yvoire',
      'See the menu and prices at La Denrée Savoyarde in Yvoire. Swiss and Savoyard fondue, cheese specialities, wines and local beers.',
    ],
  },
  booking: {
    fr: [
      '/reserver/',
      'Réserver une table à Yvoire',
      `Demandez une table à La Denrée Savoyarde, ${address} à Yvoire. Choisissez la date, le service et le nombre de personnes.`,
    ],
    en: [
      '/en/book/',
      'Book a table in Yvoire',
      `Request a table at La Denrée Savoyarde, ${address} in Yvoire. Choose your date, service and party size.`,
    ],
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
type Lang = 'fr' | 'en'
export const bookingCopy = {
  fr: {
    heading: 'On vous garde une table ?',
    intro: `On vous attend au ${address}, à Yvoire. Dites-nous combien vous serez, puis choisissez votre date et votre service.`,
    confirmation: 'Votre table est réservée dès que l’équipe vous confirme la demande.',
    conditions:
      'Aucun paiement en ligne. Pour annuler, utilisez le lien dans l’e-mail de réservation ou appelez le restaurant.',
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
    [
      'Où manger une fondue à Yvoire ?',
      `La Denrée Savoyarde propose des fondues et des spécialités au fromage au cœur du village médiéval, au ${address}, près du lac Léman.`,
    ],
    [
      'Où consulter les horaires ?',
      'La rubrique Accès et horaires indique les services de la semaine et les fermetures annoncées.',
    ],
    [
      'Comment réserver une table ?',
      'Choisissez votre date, votre service et le nombre de personnes dans le formulaire de réservation. ' +
        bookingCopy.fr.confirmation,
    ],
  ],
  en: [
    [
      'Where can I eat fondue in Yvoire?',
      `La Denrée Savoyarde serves fondue and Savoyard cheese specialities at ${address} in the medieval village, near Lake Geneva.`,
    ],
    [
      'Where can I check opening hours?',
      'The directions and hours section lists weekly services and announced closures.',
    ],
    [
      'How do I book a table?',
      'Choose your date, service and party size on the booking page. ' + bookingCopy.en.confirmation,
    ],
  ],
}
export const faqSections = {
  fr: [
    {
      title: 'À table',
      items: [
        faq.fr[0],
        [
          'Peut-on commander une fondue pour une personne ?',
          'Oui, vous pouvez commander une fondue pour une seule personne, même si le reste de la table choisit autre chose.',
        ],
        [
          'Peut-on manger une fondue sans alcool ?',
          'Oui, nous pouvons préparer toutes nos fondues avec du jus de tomate à la place du vin blanc. Précisez-le à la commande.',
        ],
        [
          'Que proposez-vous aux végétariens ?',
          'Vous pouvez choisir une fondue ou certaines de nos salades. Nos tartiflettes contiennent du bacon. Dites-nous ce que vous aimez, nous pouvons aussi adapter un plat.',
        ],
        [
          'Quelles spécialités proposez-vous ?',
          'Nous servons des fondues suisses et savoyardes ainsi que d’autres spécialités au fromage. Retrouvez les plats et leurs prix sur la carte.',
        ],
        [
          'Que peut-on boire avec une fondue ?',
          'Nous proposons notamment des vins et des bières locales. Demandez à l’équipe ce qui accompagne le mieux votre choix de fondue.',
        ],
        [
          'Comment signaler une allergie alimentaire ?',
          `Appelez-nous au ${phone.national} avant votre visite pour parler des ingrédients avec l’équipe.`,
        ],
      ],
    },
    {
      title: 'Réserver une table',
      items: [
        faq.fr[2],
        [
          'Peut-on venir sans réservation ?',
          'Oui, nous vous accueillons sans réservation selon les places disponibles.',
        ],
        [
          'Comment réserver pour un groupe ?',
          `Le formulaire accepte jusqu’à 20 personnes. À partir de 21 personnes, appelez-nous au ${phone.national} pour organiser votre venue.`,
        ],
        [
          'Peut-on dîner au restaurant ?',
          'Oui, les jours où nous ouvrons le soir. Appelez-nous pour connaître les disponibilités au dîner.',
        ],
        [
          'Pourquoi certaines dates sont-elles grisées ?',
          'Seules les dates avec un service encore disponible en ligne sont sélectionnables. Si aucun créneau ne s’affiche, appelez le restaurant pour vous renseigner.',
        ],
        [
          'Quelles informations faut-il pour réserver ?',
          'Indiquez le nombre de personnes, la date, le service, votre nom et votre adresse e-mail. Votre numéro de téléphone est facultatif.',
        ],
        ['Faut-il payer en ligne ?', 'Le formulaire permet de demander une table sans paiement en ligne.'],
        [
          'Quels moyens de paiement acceptez-vous sur place ?',
          'Vous pouvez régler par carte bancaire ou en espèces. Nous n’acceptons pas les chèques-vacances.',
        ],
        [
          'Que signifie « Demande reçue » ?',
          'Votre demande a bien été transmise. Attendez la confirmation de l’équipe avant de considérer votre table comme réservée.',
        ],
        [
          'Comment annuler une réservation ?',
          'Utilisez le lien d’annulation dans votre e-mail de réservation ou appelez le restaurant.',
        ],
      ],
    },
    {
      title: 'Préparer sa visite à Yvoire',
      items: [
        [
          'Peut-on manger en terrasse ?',
          'Oui, nous avons deux terrasses. La première donne sur la rue. Pour rejoindre la seconde, traversez la salle du restaurant.',
        ],
        [
          'Quelle terrasse est accessible en fauteuil roulant ?',
          'La terrasse côté rue est accessible de plain-pied. Il y a une petite marche à l’entrée de la salle, puis une autre marche et du gravier pour accéder à la terrasse arrière.',
        ],
        [
          'À quelle période le restaurant est-il ouvert ?',
          'Nous vous accueillons de février à octobre et pendant les vacances de Noël. Vérifiez les jours de service avant de vous déplacer.',
        ],
        faq.fr[1],
        [
          'Où se garer à Yvoire ?',
          'Le parking Cité médiévale est le plus proche de l’entrée du village, près de la porte de Rovorée. Vous pouvez aussi stationner au Pré-Ponce ou au parking privé de la route de Messery. Vérifiez le tarif à l’entrée.',
        ],
        [
          'Peut-on venir en bateau depuis Nyon ?',
          'Oui, la ligne N3 de la CGN relie Nyon à Yvoire sur le lac Léman. Vérifiez les départs et le dernier retour pour la date de votre visite.',
          'Horaires et billets de la CGN',
        ],
        [
          'Comment rejoindre le restaurant depuis le débarcadère ?',
          'En quittant le bateau, remontez vers la Grande Rue. Suivez-la jusqu’au bout du village, puis prenez la rue de l’Église à gauche. Vous nous trouverez au numéro 36.',
        ],
        [
          'Quelle adresse saisir dans mon GPS ?',
          `Indiquez ${address}, ${postalCode} ${town}. Le lien « Nous trouver » donne aussi accès à l’itinéraire sur Google Maps.`,
        ],
        ['Comment joindre La Denrée Savoyarde ?', `Appelez le ${phone.national} ou écrivez à ${email}.`],
      ],
    },
  ],
  en: [
    {
      title: 'Food and drink',
      items: [
        faq.en[0],
        [
          'Can I order fondue for one?',
          'Yes, you can order an individual fondue even if everyone else at your table chooses something different.',
        ],
        [
          'Can you make fondue without alcohol?',
          'Yes, we can make any of our fondues with tomato juice instead of white wine. Just ask when you order.',
        ],
        [
          'What can vegetarians eat?',
          'You can choose a fondue or one of our vegetarian salads. Our tartiflettes contain bacon. Tell us what you like and we can also adapt a dish for you.',
        ],
        [
          'What are your specialities?',
          'We serve Swiss and Savoyard fondues and other cheese dishes. See our menu for dishes and prices.',
        ],
        [
          'What can I drink with fondue?',
          'We offer wines and local beers. Ask our team which drink goes best with your fondue.',
        ],
        [
          'How do I tell you about a food allergy?',
          `Please call us on ${phone.international} before your visit to discuss ingredients with our team.`,
        ],
      ],
    },
    {
      title: 'Booking a table',
      items: [
        faq.en[2],
        ['Can I come without a booking?', 'Yes, we welcome walk-ins when we have tables available.'],
        [
          'How do I book for a group?',
          `You can request a table for up to 20 people online. For groups of 21 or more, please call ${phone.international}.`,
        ],
        [
          'Do you serve dinner?',
          'Yes, on days when we open in the evening. Please call us to check dinner availability.',
        ],
        [
          'Why are some dates greyed out?',
          'You can only select dates with a sitting still available online. If you see no available times, please call us to enquire.',
        ],
        [
          'What details do I need to book?',
          'Choose your party size, date and sitting, then enter your name and email address. Your phone number is optional.',
        ],
        ['Do I need to pay online?', 'You can request a table without making an online payment.'],
        [
          'How can I pay at the restaurant?',
          'We accept bank cards and cash. We do not accept French holiday vouchers (chèques-vacances).',
        ],
        [
          'What does “Request received” mean?',
          'We have received your request. Please wait for our team to confirm your booking before making plans.',
        ],
        [
          'How do I cancel my booking?',
          'Use the cancellation link in your booking email or call the restaurant.',
        ],
      ],
    },
    {
      title: 'Visiting Yvoire',
      items: [
        [
          'Can we eat outside?',
          'Yes, we have two terraces. One faces the street and the other is at the back, through the dining room.',
        ],
        [
          'Which terrace has wheelchair access?',
          'The street terrace has step-free access. There is a small step into the dining room, then another step and a gravel surface on the way to the rear terrace.',
        ],
        [
          'When is the restaurant open during the year?',
          'We welcome guests from February to October and during the Christmas holidays. Check our opening days before travelling.',
        ],
        faq.en[1],
        [
          'Where can I park in Yvoire?',
          'Cité médiévale is the closest car park to the village entrance, by the Porte de Rovorée. Other options include Pré-Ponce and the private car park on Route de Messery. Check the rates at the entrance.',
        ],
        [
          'Can I take a boat from Nyon?',
          'Yes, CGN’s N3 ferry crosses Lake Geneva from Nyon to Yvoire. Check departures and the last return sailing for the day of your visit.',
          'CGN timetables and tickets',
        ],
        [
          'How do I walk to the restaurant from the pier?',
          'Walk uphill from the pier to Grande Rue. Follow it to the end of the village, then turn left onto Rue de l’Église. We are at number 36.',
        ],
        [
          'What address should I enter in my sat nav?',
          `Enter ${address}, ${postalCode} ${town}, France. You can also select “Find us” for directions on Google Maps.`,
        ],
        ['How can I contact La Denrée Savoyarde?', `Call ${phone.international} or email ${email}.`],
      ],
    },
  ],
}

export function head(page: Page | 'cancel', lang: Lang) {
  if (page === 'cancel')
    return '<title>La Denrée Savoyarde</title><meta name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer">'
  const [path, label, description] = pages[page][lang]
  const title = label + ' | ' + brand
  const url = origin + path
  const image = origin + '/icon-512.png'
  const restaurant = {
    '@type': 'Restaurant',
    '@id': origin + '/#restaurant',
    name: brand,
    url: origin + '/',
    image,
    logo: origin + '/icon-512.png',
    telephone: phone.e164,
    email,
    address: {
      '@type': 'PostalAddress',
      streetAddress: address,
      postalCode,
      addressLocality: town,
      addressRegion: 'Haute-Savoie',
      addressCountry: 'FR',
    },
    geo: { '@type': 'GeoCoordinates', ...coordinates },
    servesCuisine: ['Savoyarde', 'Française'],
    hasMenu: origin + pages.dishes[lang][0],
    acceptsReservations: origin + pages.booking[lang][0],
  }
  const publisher = {
    '@type': 'Organization',
    '@id': origin + '/#publisher',
    name: 'La Perche',
    url: origin + pages.legal[lang][0],
    email,
    telephone: phone.e164,
    logo: restaurant.logo,
    contactPoint: { '@type': 'ContactPoint', contactType: 'reservations', telephone: phone.e164, email },
  }
  const webPage = {
    '@type': 'WebPage',
    '@id': url,
    url,
    name: title,
    description,
    inLanguage: lang,
    about: { '@id': restaurant['@id'] },
    publisher: { '@id': publisher['@id'] },
  }
  const entries = page === 'faq' ? faqSections[lang].flatMap((group) => group.items) : faq[lang]
  const questions = {
    '@type': 'FAQPage',
    '@id': url + '#faq',
    isPartOf: { '@id': url },
    mainEntity: entries.map(([question, answer]) => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: { '@type': 'Answer', text: answer },
    })),
  }
  const graph = [restaurant, webPage, publisher, ...(page === 'home' || page === 'faq' ? [questions] : [])]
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
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', '\\u003c')}</script>`
}
