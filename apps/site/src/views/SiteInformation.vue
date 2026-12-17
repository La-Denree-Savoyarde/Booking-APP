<script setup lang="ts">
import { phone, email, visitingAddress } from '../contact'
import { useRoute } from 'vue-router'
import LanguageButton from '../components/LanguageButton.vue'
import SiteLegalLinks from '../components/SiteLegalLinks.vue'
import { pathFor, t } from '../publicLanguage'
import { brand } from '../seo'

const route = useRoute()
</script>

<template>
  <div class="paper">
    <div class="site-information">
      <header>
        <RouterLink :to="pathFor('home')">{{ brand }}</RouterLink>
        <LanguageButton />
      </header>
      <main v-if="route.meta.page === 'legal'">
        <h1>{{ t('Mentions légales', 'Legal notice') }}</h1>
        <h2>{{ t('Éditeur du site', 'Site publisher') }}</h2>
        <p>
          <strong>La Perche</strong> ·
          {{
            t(
              'SARL au capital social de 7 622,45 €',
              'French limited liability company with share capital of €7,622.45',
            )
          }}
        </p>
        <address>
          {{ t('Siège social', 'Registered office') }} · Rue de l’Église, 74140 Yvoire, France
        </address>
        <p>
          {{ t('Immatriculation', 'Registration') }} · 421 731 258 RCS Thonon-les-Bains<br />
          {{ t('TVA intracommunautaire', 'EU VAT number') }} · FR88 421 731 258<br />
          {{ t('Directeur de la publication', 'Publication director') }} · Pierre Mammoliti
        </p>
        <h2>{{ t('Établissement', 'Restaurant') }}</h2>
        <address>
          {{ brand }}<br />{{ t('Adresse déclarée', 'Registered establishment address') }} · 12 rue de
          l’Église, 74140 Yvoire, France
        </address>
        <p>SIRET · 421 731 258 00024</p>
        <p>
          {{ t('Adresse du restaurant', 'Visiting address') }} · {{ visitingAddress }}<br />
          <a :href="phone.href">{{ phone.international }}</a><br />
          <a :href="'mailto:' + email">{{ email }}</a>
        </p>
        <h2>{{ t('Hébergement', 'Hosting') }}</h2>
        <address>OVH SAS (OVHcloud)<br />2 rue Kellermann, 59100 Roubaix, France</address>
        <p><a href="tel:+33972101007">+33 9 72 10 10 07</a></p>
        <h2>{{ t('Réclamations', 'Complaints') }}</h2>
        <p>
          {{
            t(
              'Pour une réclamation liée à votre visite ou à votre réservation, contactez le restaurant aux coordonnées ci-dessus.',
              'For a complaint about your visit or booking, contact the restaurant using the details above.',
            )
          }}
        </p>
      </main>
      <main v-else>
        <h1>{{ t('Confidentialité', 'Privacy') }}</h1>
        <p>
          {{
            t(
              'La société La Perche est responsable du traitement des données de ce site.',
              'La Perche is the controller for personal information processed through this site.',
            )
          }}
        </p>
        <h2>{{ t('Demandes de réservation', 'Booking requests') }}</h2>
        <p>
          {{
            t(
              'Votre nom, votre adresse e-mail, le nombre de personnes et le créneau choisi sont nécessaires pour traiter votre demande de réservation. Le numéro de téléphone est facultatif et permet à l’équipe de vous joindre au sujet de la réservation.',
              'Your name, email address, party size and chosen time are needed to handle your booking request. Your phone number is optional and lets the team contact you about your booking.',
            )
          }}
        </p>
        <p>
          {{
            t(
              'Ces données sont utilisées pour donner suite à votre demande puis, si elle est confirmée, pour gérer la réservation, les rappels et l’annulation. L’équipe chargée des réservations peut y accéder. Le prestataire d’hébergement les stocke et le service de messagerie transmet les e-mails liés à la réservation.',
              'We use this information to respond to your request and, if confirmed, manage your booking, reminders and cancellation. The team responsible for bookings can access it. The hosting provider stores it, and an email service delivers the emails about your booking.',
            )
          }}
        </p>
        <p>
          {{
            t(
              'Ce traitement repose sur votre demande de réservation et son exécution.',
              'This processing is based on your booking request and the fulfilment of that booking.',
            )
          }}
        </p>
        <h2>{{ t('Carte Google Maps', 'Google Maps') }}</h2>
        <p>
          {{
            t(
              'La carte intégrée se charge uniquement avec votre accord. Google peut alors recevoir des données techniques et utiliser des cookies pour afficher la carte, mesurer son utilisation et personnaliser ses services. Vous pouvez retirer votre accord à tout moment dans le bloc de la carte.',
              'The embedded map loads only with your consent. Google may then receive technical data and use cookies to display the map, measure usage and personalise its services. You can withdraw consent at any time in the map section.',
            )
          }}
          <a
            :href="
              t('https://policies.google.com/privacy?hl=fr', 'https://policies.google.com/privacy?hl=en')
            "
            >{{ t('Confidentialité Google', 'Google Privacy Policy') }}</a>.
        </p>
        <h2>{{ t('Protection contre les robots', 'Bot protection') }}</h2>
        <p>
          {{
            t(
              'Le formulaire utilise Cloudflare Turnstile pour protéger le service contre les envois automatisés. Cloudflare reçoit des informations techniques, dont votre adresse IP.',
              'The form uses Cloudflare Turnstile to protect the service from automated submissions. Cloudflare receives technical information, including your IP address.',
            )
          }}
          <a href="https://developers.cloudflare.com/turnstile/reference/turnstile-privacy-addendum/">{{
            t('Information de Cloudflare sur Turnstile', 'Cloudflare privacy information for Turnstile')
          }}</a>
        </p>
        <h2>{{ t('Vos droits', 'Your rights') }}</h2>
        <p>
          {{
            t(
              'Pour demander l’accès, la rectification ou l’effacement de vos données, exercer vos autres droits ou poser une question sur leur utilisation, contactez le restaurant.',
              'To request access, correction or deletion, exercise your other rights, or ask how your data is used, contact the restaurant.',
            )
          }}
          <a :href="'mailto:' + email">{{ email }}</a>.
          {{
            t(
              'Vous pouvez aussi adresser une réclamation à la',
              'You can also lodge a complaint with the French data protection authority, the',
            )
          }}
          <a href="https://www.cnil.fr/fr/adresser-une-plainte">CNIL</a>.
        </p>
      </main>
      <footer><SiteLegalLinks /></footer>
    </div>
  </div>
</template>

<style scoped>
.paper {
  padding: var(--safe-top) var(--safe-right) var(--safe-bottom) var(--safe-left);
  color: var(--color);
  background: var(--background);
  min-height: 100svh;
  --background: #faf2e4;
  --color: #35261e;
}
.site-information {
  max-width: 42rem;
  margin: auto;
  padding: 1.4rem 1rem 3rem;
  line-height: 1.6;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
h1,
h2 {
  font-family: Georgia, serif;
}
address {
  font-style: normal;
}
footer {
  margin-top: 2rem;
}
a {
  color: #912521;
  text-decoration: underline;
}
a:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 3px;
}
</style>
