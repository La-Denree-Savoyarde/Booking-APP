# Booking APP — La Denrée Savoyarde

## Panel Ionic Vue et Booking API

Appliquer les migrations de Booking-API, puis démarrer le back sur le port 8080. Depuis la racine du front, lancer `pnpm install` puis `pnpm dev`. Avec `VITE_BOOKING_API_BASE_URL=/api/v1`, Vite transfère les appels vers `http://localhost:8080`. Pour un autre port, renseigner `VITE_BOOKING_API_PROXY_TARGET` dans `apps/pwa/.env.local`. En production, servir `/api/v1` sous la même origine que le front ou renseigner une URL d’API complète dont le site est compatible avec le cookie de session `SameSite=Lax`. Pour une origine distincte, l’ajouter à `CORS_ALLOWED_ORIGINS` dans Booking-API.

Sur l’écran de connexion, saisir l’identifiant `admin` ou `employee` et le mot de passe utilisé lors de la création de ce compte dans Booking-API. Le compte administrateur demande un code à six chiffres transmis par le back. La session utilise le cookie HttpOnly émis par le serveur.

Après connexion, la barre du bas donne accès aux réservations et aux horaires. La carte est réservée au compte administrateur. L’icône de compte en haut à droite permet de consulter son rôle et de se déconnecter. Les liens utilisent Vue Router avec fragment.

Le calendrier lit les réservations du serveur par date pour la semaine ou le mois affiché. Utiliser Actualiser pour récupérer les nouvelles demandes. L’administrateur peut créer une réservation téléphonique confirmée, confirmer une demande ou annuler une réservation. L’employé conserve la lecture seule dans le panneau. Les tables déjà attribuées sont affichées.

La carte charge les plats visibles et masqués depuis le serveur. L’administrateur peut ajouter, modifier, masquer, publier ou supprimer un plat après confirmation. Les prix sont saisis en euros, puis envoyés en centimes. Le serveur enregistre le plat et applique la visibilité choisie sur le site public.

Le bouton **Aperçu public** lit la route publique `GET /menu` sans cookie. Tant que l’aperçu est ouvert, il est rechargé après l’enregistrement d’un plat ou un changement de visibilité.

Les photos sont des aperçus en mémoire. Elles ne sont jamais envoyées à l’API et disparaissent au rechargement ou à la déconnexion.

### Rubriques de la carte

Le panneau interprète le champ entier `display_order` selon les plages inclusives suivantes. Le serveur continue à trier par ordre croissant puis par date de création.

| Rubrique | Premier rang | Dernier rang |
| --- | ---: | ---: |
| Entrées | 100000000 | 100999999 |
| Plats | 101000000 | 101999999 |
| Accompagnements | 102000000 | 102999999 |
| Desserts | 103000000 | 103999999 |

Tout rang hors de ces plages apparaît dans **À classer** et conserve sa valeur jusqu’au classement manuel. Un ancien rang déjà compris dans une plage est interprété selon cette convention. Les noms des rubriques ne sont pas envoyés au serveur. Le site public reçoit toujours la liste ordonnée. Un autre client qui modifie les plats doit préserver ce champ.

Un changement de rubrique place le plat à la fin de sa nouvelle rubrique. Les boutons de déplacement dans la fiche agissent immédiatement sur toute la rubrique, même si la liste est filtrée. Chaque écriture porte sur un plat entier. Le déplacement peut donc être partiel en cas d’échec ou de modifications simultanées. Le panneau relit alors la liste. Vérifier l’ordre avant de réessayer.

### Horaires

Dans **Horaires**, toucher un jour pour modifier ses services et éventuellement les appliquer à d’autres jours. La publication remplace la semaine sur le serveur. Le panneau relit la semaine avant l’envoi pour conserver les autres jours et signaler les conflits détectés. Deux écritures simultanées restent possibles.

Les congés sont publiés sur le site. Le calendrier accepte un glissement ou deux dates, y compris sur plusieurs mois. Un chevauchement déclenche un avertissement. Les horaires saisonniers restent des simulations en mémoire, distinctes de l’affichage publié. Ils disparaissent au rechargement ou à la déconnexion.

### Réservation publique et Cloudflare Turnstile

Le formulaire public est accessible sur `/#/reserver`. Il envoie la demande et le jeton Turnstile à `POST /api/v1/bookings`. Les services proposés sont 12 h et 13 h 30.

Appliquer la migration 00004 du back. Configurer `VITE_TURNSTILE_SITE_KEY` avant la compilation et `TURNSTILE_SECRET_KEY` uniquement côté serveur. Sans clé publique, le formulaire bloque l’envoi. Vérifier également la configuration des e-mails.

Pour les liens d’annulation, régler `FRONTEND_BASE_URL` sur l’origine de la PWA et servir son index pour `/cancel/<token>`. Le client doit confirmer avant toute annulation.

## Prototype autonome

Les fichiers ci-dessous décrivent la maquette indépendante de la PWA connectée.

### Livrables

- [index.html](./index.html) — prototype interactif autonome
- [Ecrans.pdf](./Ecrans.pdf) — maquettes responsive avec sommaire
- [Cahier.pdf](./Cahier.pdf) — cahier des charges métier
- [PNG/](./PNG/) — aperçus mobile, tablette et ordinateur
- [Dossier.zip](./Dossier.zip) — archive complète

Les données affichées sont fictives. Le prototype ne contacte aucun serveur et n'envoie aucune notification. Le code de démonstration 2FA est `123456`.

