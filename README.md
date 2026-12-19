# La Denrée Savoyarde

Le dépôt contient deux applications Vue 3 avec Vue Router, TypeScript, Vite et les icônes Ionicons. Les maquettes et le brief sont dans [docs](./docs).

[Carte du front, points d’entrée et tests par fonctionnalité](./AGENTS.md) · `pnpm graph booking.ts` affiche les dépendances d’un fichier.

[Backend handoff in English — API requests, response examples, validation rules and compatibility checks](./docs/backend-handoff.md)

[Détail des améliorations du front et des vérifications, en anglais](./docs/frontend-improvements.md)

| Application | Développement | Contenu |
| --- | --- | --- |
| Site public | http://localhost:5173 | Restaurant, carte, réservation et annulation par lien |
| PWA du personnel | http://localhost:5174 | Connexion, calendrier, réservations téléphoniques, carte et horaires |

Les vues et composants appartiennent à leur application. Les fonctions communes sont dans `packages/shared`. Chaque application déclare ses routes dans `src/main.ts`.

## Développement

Utiliser Node 24 et la version de pnpm indiquée dans `package.json`. À la racine, lancer `pnpm install --frozen-lockfile` puis `pnpm dev`. Pour une seule application, utiliser `pnpm dev:site` ou `pnpm dev:pwa`. Le développement connecté utilise une API disponible sur le port 8080 par défaut.

Chaque application possède son propre fichier `.env.local` (voir `.env.example`). Vite transmet `/api/v1` au backend. Adapter `VITE_BOOKING_API_PROXY_TARGET` si nécessaire.

### Vérifier le front sans joindre l’API

Après installation des dépendances et des navigateurs Playwright, exécuter les commandes suivantes dans PowerShell.

```powershell
pnpm check
$env:PRERENDER_OFFLINE = '1'
try { pnpm build } finally { Remove-Item Env:PRERENDER_OFFLINE }
pnpm test:e2e
```

- `pnpm check` lance ESLint, Knip, Prettier, TypeScript sur les deux applications, la vérification de la carte et les tests unitaires. Sur un dépôt neuf, la vérification des types génère les images du site si leur manifeste manque.
- `pnpm format` formate les sources, les scripts, les fichiers de configuration et les tests du front. Les fichiers générés sont exclus.
- `pnpm check:graph` vérifie les chemins, les flèches et les tests cités dans [la carte du front](AGENTS.md). Il vérifie aussi la compilation des modèles Vue et détecte les cycles entre modules à l’exécution.
- **Compilation** — `PRERENDER_OFFLINE=1` génère les pages statiques sans charger les horaires ni la carte. Cette option concerne seulement le prérendu. Le navigateur utilise toujours l’adresse d’API configurée à la compilation.
- **Navigateurs** — Pour installer les moteurs, lancer `pnpm exec playwright install chromium firefox webkit`. Les tests simulent les réponses API et Turnstile. Les trois serveurs locaux utilisent les ports 5393 à 5395. En cas de conflit, définir `PW_BASE_PORT` pour déplacer les trois ports ensemble.
- **Rendu** — `pnpm test:visual` compare le formulaire en développement et après compilation, puis les actions du calendrier avant et après navigation, aux largeurs 320, 390, 768 et 1440 px. Les captures en échec sont jointes aux traces. Ces comparaisons font aussi partie de `pnpm test:e2e`.
- **Maintenance** — La CI vérifie le code avant de compiler. La configuration Dependabot prévoit une vérification hebdomadaire des dépendances du projet et des actions GitHub.

Les requêtes expirent après 15 s en lecture, 30 s en écriture et 60 s pour une photo. Aucune écriture n’est relancée automatiquement. Si la réponse manque, vérifier le résultat avant de renvoyer la demande. La relecture d’un plat ou des horaires détecte des conflits déjà survenus. Deux modifications peuvent encore se croiser entre la lecture et l’enregistrement.

## VPS OVH

Lancer `pnpm build`. Servir `apps/site/dist` à la racine du domaine public et `apps/pwa/dist` sur un sous-domaine distinct en HTTPS. Les deux fichiers `.env.production` définissent `VITE_BOOKING_API_BASE_URL=https://api.ladenreesavoyarde.fr/api/v1`. Vite intègre cette adresse à la compilation. Pour la remplacer localement en production, utiliser `.env.production.local` puis recompiler. Sur le site, servir `/cancel/index.html` pour `/cancel/<token>`. Ajouter le domaine HTTPS exact de la PWA aux origines CORS autorisées dans Booking-API avant la mise en ligne.

Si l’ancienne PWA était installée sur le domaine public, prévoir le retrait de son service worker et la réinstallation sur le domaine du personnel.

## Espace du personnel

Sur l’écran de connexion, saisir l’identifiant `admin` ou `employee` et le mot de passe utilisé lors de la création de ce compte dans Booking-API. Le compte administrateur demande un code à six chiffres transmis par le back. La session utilise le cookie HttpOnly émis par le serveur.

Après connexion, la barre du bas donne accès aux réservations et aux horaires. La carte est réservée au compte administrateur. L’icône de compte en haut à droite permet de consulter son rôle et de se déconnecter. Les liens utilisent Vue Router avec fragment.

Le calendrier charge en priorité le jour sélectionné, puis les dates voisines de la semaine ou du mois, avec quatre lectures simultanées au maximum. Les données restent en mémoire pendant la session et sont réutilisées pendant une minute. Utiliser Actualiser pour récupérer les nouvelles demandes. Si la lecture échoue, les derniers chiffres connus restent visibles avec leur heure de lecture. Sans données, les compteurs restent masqués.

L’administrateur peut créer une réservation téléphonique confirmée, confirmer une demande ou annuler une réservation en attente, confirmée ou installée. Une réservation terminée reste dans les totaux sans pouvoir être annulée. Si un créneau expire pendant une saisie téléphonique, le personnel doit choisir un autre service. L’employé conserve la lecture seule dans le panneau. Les tables déjà attribuées sont affichées.

La carte charge les plats visibles et masqués depuis le serveur. L’administrateur peut ajouter, modifier, masquer, publier ou supprimer un plat après confirmation. Les prix sont saisis en euros, puis envoyés en centimes. Le serveur enregistre le plat et applique la visibilité choisie sur le site public.

Le bouton **Aperçu public** lit la route publique `GET /menu` sans cookie. Tant que l’aperçu est ouvert, il est rechargé après l’enregistrement d’un plat ou un changement de visibilité.

Enregistrer un plat avec une nouvelle photo envoie le JPEG recadré à `POST /api/v1/admin/menu/{id}/photo` (champ multipart `photo`). Si l’envoi échoue, réessayer dans la fiche ouverte pour conserver le recadrage.

Dans la fiche d’un plat, **Supprimer la photo** demande une confirmation puis appelle `DELETE /api/v1/admin/menu/{id}/photo`. Cette action supprime définitivement le fichier et conserve le plat. Si la suppression échoue, la photo reste visible et l’administrateur peut réessayer.

Pour les photos déjà publiées, le site et la PWA résolvent `photo_url` commençant par `/uploads/` ou `uploads/` à la racine de l’API, par exemple `https://api.ladenreesavoyarde.fr/uploads/icon-512.png`. En développement avec une API relative, le proxy Vite transmet ces chemins à la même cible que les requêtes API.

Pour ajouter une image de secours, placer sa photo dans `apps/site/src/assets/dishes/` avec l’identifiant du plat comme nom de fichier (JPEG, WebP ou AVIF), puis recompiler le site. La carte affiche la photo uniquement avec le plat publié.

Depuis **Réservations**, **Mode service** affiche les réservations actives du jour à Yvoire. Il actualise la journée chaque minute et au retour au premier plan. En cas de perte de connexion, la dernière liste consultée reste visible en mémoire avec son heure de lecture. Sur les appareils compatibles, le personnel peut garder l’écran allumé pendant le service.

### Rubriques de la carte

Le panneau interprète le champ entier `display_order` selon les plages inclusives suivantes. Le serveur continue à trier par ordre croissant puis par date de création.

| Rubrique | Premier rang | Dernier rang |
| --- | ---: | ---: |
| Entrées | 100000000 | 100999999 |
| Les spécialités franco-suisses | 101000000 | 101999999 |
| Accompagnements | 102000000 | 102999999 |
| Desserts | 103000000 | 103999999 |
| Les fondues | 104000000 | 104999999 |
| Rubriques personnalisées | 105000000 | 105999999 |

Tout rang hors de ces plages apparaît dans **À classer** et conserve sa valeur jusqu’au classement manuel. Un ancien rang déjà compris dans une plage est interprété selon cette convention. Une rubrique personnalisée vide est conservée dans une entrée masquée. Les plats classés dans cette rubrique portent son nom dans un préfixe de description que le front retire avant affichage. La convention est décrite dans [menuSections.ts](packages/shared/menuSections.ts). Le site public reçoit toujours la liste ordonnée. Un autre client qui modifie les plats doit préserver ce champ.

Un changement de rubrique place le plat à la fin de sa nouvelle rubrique. Les boutons de déplacement dans la fiche agissent immédiatement sur toute la rubrique, même si la liste est filtrée. Chaque écriture porte sur un plat entier. Le déplacement peut donc être partiel en cas d’échec ou de modifications simultanées. Le panneau relit alors la liste. Vérifier l’ordre avant de réessayer.

### Horaires

Dans **Horaires**, toucher un jour pour modifier ses services et éventuellement les appliquer à d’autres jours. La publication remplace la semaine sur le serveur. Le panneau relit la semaine avant l’envoi pour conserver les autres jours et signaler les conflits détectés. Deux écritures simultanées restent possibles.

Les congés sont publiés sur le site. Le calendrier accepte un glissement ou deux dates, y compris sur plusieurs mois. Un chevauchement déclenche un avertissement. Sur une semaine vide, une saison publie une semaine type après création des fermetures avant et après la période. La fermeture de fin de saison court jusqu’au 31 décembre 9999. Retirer la saison ferme la semaine puis supprime ces fermetures. Une seule saison est possible à la fois.

### Réservation publique et Cloudflare Turnstile

Le formulaire public est accessible sur `/reserver/`. Il envoie la demande et le jeton Turnstile à `POST /api/v1/bookings`. Les services par défaut sont 12 h et 13 h 30. Le formulaire recalcule les créneaux à chaque minute visible, au retour sur la page et à la validation. Si l’heure choisie est passée, le client doit choisir un nouveau créneau. Ses coordonnées sont conservées.

Le site et la PWA utilisent automatiquement services_by_day de /schedule/status (0 = dimanche, 6 = samedi). Une liste vide indique une journée sans service. Les fermetures exceptionnelles restent prioritaires. En absence de ce champ, le comportement historique reste actif et VITE_INTERVAL_SERVICES=true permet de tester les services calculés à partir des plages horaires.

Appliquer la migration 00004 du back. Configurer `VITE_TURNSTILE_SITE_KEY` dans le site avant la compilation et `TURNSTILE_SECRET_KEY` uniquement côté serveur. Sans clé publique, le formulaire bloque l’envoi. Vérifier également la configuration des e-mails.

Pour les liens d’annulation, régler `FRONTEND_BASE_URL` sur l’origine du site public et servir `/cancel/index.html` pour `/cancel/<token>`. Le client doit confirmer avant toute annulation.

### À transmettre au développeur de Booking-API

- **Newsletter** — Fournir le contrat d’inscription sur consentement facultatif, la preuve du consentement et un lien individuel dans chaque e-mail de campagne. Confirmer par e-mail et rendre la désinscription effective dans la liste utilisée pour les envois. Le contrat peut aussi passer par un prestataire de newsletter.
- **Allergies** — Prévoir un champ facultatif distinct, rejeter les données d’allergie en l’absence de consentement explicite et réserver l’accès à l’équipe habilitée. Préciser la durée de conservation et le mécanisme de retrait du consentement avant d’activer le champ public. Le formulaire renvoie actuellement vers le téléphone.
- **Réservations** — Appliquer la durée de conservation décidée pour l’adresse e-mail de réservation, jusqu’au début du créneau, et préciser le traitement des annulations, journaux et sauvegardes. Confirmer la règle effectivement appliquée pour mettre à jour la politique de confidentialité. Tester sur une base et une boîte de réception dédiées.

## Prototype autonome

Les fichiers ci-dessous décrivent la maquette indépendante de la PWA connectée.

### Livrables

- [index.html](./docs/index.html) — prototype interactif autonome
- [Ecrans.pdf](./docs/Ecrans.pdf) — maquettes responsive avec sommaire
- [Cahier.pdf](./docs/Cahier.pdf) — cahier des charges métier
- [PNG/](./docs/PNG/) — aperçus mobile, tablette et ordinateur
- [Dossier.zip](./docs/Dossier.zip) — archive complète

Les données affichées sont fictives. Le prototype ne contacte aucun serveur et n'envoie aucune notification. Le code de démonstration 2FA est `123456`.


### Déploiement GitHub Actions

Les pull requests vers `main` lancent les tests et les deux compilations. Un push sur `main` déploie ensuite les deux applications par SSH. Les fichiers existants de même nom sont remplacés. Les anciens fichiers restent sur le disque.

| Hôte prévu | Racine à servir sur le VPS |
| --- | --- |
| `ladenreesavoyarde.fr` | `/opt/lds/frontend/dist` |
| `app.ladenreesavoyarde.fr` | `/opt/lds/pwa/dist` |

Avant le premier déploiement, préparer ces dossiers avec les droits d’écriture pour `deploy`, configurer les domaines et HTTPS, puis autoriser l’origine de la PWA dans Booking-API. Le site publie un script de retrait à l’ancienne adresse `/sw.js` pour désinstaller le service worker du personnel sur le domaine public.

Conserver les secrets GitHub `VPS_HOST` et `VPS_SSH_KEY`. Définir la clé publique `VITE_TURNSTILE_SITE_KEY` dans les variables ou secrets Actions. Son absence bloque le déploiement pour éviter de publier un formulaire inutilisable. La variable `VITE_GOOGLE_MAPS_EMBED_KEY` est facultative. La clé secrète Turnstile reste exclusivement sur le backend.

## Référencement et pré-rendu

La compilation du site produit douze pages HTML, un plan de site XML, un manifeste et une page d’annulation non indexable. Les liens historiques en `/#/...` restent utilisables avec JavaScript. Le site sert les mêmes informations aux visiteurs et aux robots.

| Français | Anglais |
| --- | --- |
| `/` | `/en/` |
| `/plats/` | `/en/menu/` |
| `/faq/` | `/en/faq/` |
| `/reserver/` | `/en/book/` |
| `/mentions-legales/` | `/en/legal-notice/` |
| `/confidentialite/` | `/en/privacy/` |

Le pré-rendu lit uniquement la carte publique et les horaires publiés à la compilation. Si l’API est indisponible, les pages indiquent comment joindre le restaurant. Le navigateur recharge les données à chaque ouverture. Relancer la compilation après une modification importante pour actualiser la version sans JavaScript. Le formulaire interactif et l’annulation nécessitent JavaScript.

Sur le VPS, servir en priorité les fichiers et les index de répertoires. La réponse HTML de `/plats/` doit provenir de `plats/index.html`, avec `/plats/` comme URL canonique. La même règle s’applique à la réservation et aux pages anglaises. Un repli général sur `/index.html` masque ces pages aux robots, même quand les fichiers prérendus sont présents. Les liens d’annulation doivent recevoir la page dédiée, avec ses en-têtes de confidentialité et d’indexation. Exemple pour Nginx à intégrer au serveur du site public.

```nginx
index index.html;
location ~ ^/(en/)?cancel/ {
    add_header X-Robots-Tag "noindex, nofollow" always;
    add_header Referrer-Policy "no-referrer" always;
    try_files /cancel/index.html =404;
}
location = /lieu { return 301 "/#visit-title"; }
location = /acces { return 301 "/#visit-title"; }
location / { try_files $uri $uri/ =404; }
```

Sur le VPS actuel, le conteneur `lds-caddy-1` monte `/opt/lds/Caddyfile` sur `/etc/caddy/Caddyfile` et `/opt/lds/frontend/dist` sur `/srv/frontend`. Dans le bloc de `ladenreesavoyarde.fr` et `www.ladenreesavoyarde.fr`, utiliser le contenu de [public-site.caddy](apps/site/deploy/public-site.caddy) à la place des anciennes directives statiques de repli. Conserver les imports Cloudflare, les en-têtes et la compression existants ainsi que les blocs des autres hôtes.

```sh
docker exec lds-caddy-1 caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
docker exec lds-caddy-1 caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
```

#### Tri des fichiers dans /opt/lds

Conserver le `Caddyfile` actif, `docker-compose.prod.yml` et les répertoires de certificats, d’applications et d’uploads. Avant tout déplacement, contrôler les montages, les imports (y compris les motifs avec joker) et les scripts de déploiement.

```sh
cd /opt/lds || exit 1
docker inspect lds-caddy-1 --format '{{range .Mounts}}{{println .Source "->" .Destination}}{{end}}'
grep -nE 'import|uploads|file_server|reverse_proxy' Caddyfile *.caddy
grep -nE 'caddy|Caddy|uploads' docker-compose.prod.yml
```

Comparer chaque `Caddyfile.before-*` et `Caddyfile.public-backup.*` au fichier actif avec `diff -u`. Vérifier séparément si `public-site-*.caddy` est encore importé. Archiver uniquement les copies sans référence hors des dossiers servis ou importés. Valider ensuite la configuration avec la commande ci-dessus et vérifier le site, la PWA et une image connue sous `/uploads/`. En cas d’échec, restaurer les fichiers déplacés avant tout rechargement.

Le workflow frontend transfère les fichiers compilés. L’installation et le rechargement de la règle Caddy sur le VPS s’effectuent séparément. Pour tester le même fragment localement, définir `LDS_SITE_ROOT` vers le dossier `apps/site/dist` compilé, importer le fragment dans un hôte HTTP local, puis lancer `node apps/site/verify-build.mjs --preview=http://127.0.0.1:8180` depuis la racine du dépôt.

Dans le bloc de `staff.ladenreesavoyarde.fr`, importer [staff-headers.caddy](apps/pwa/deploy/staff-headers.caddy) en conservant le routage existant. Les deux applications intègrent aussi leur CSP dans le HTML compilé. Si l’adresse de l’API change, adapter les deux fragments Caddy en même temps que la configuration Vite. Les photos distantes doivent provenir de `/uploads/` sur cet hôte. Le site public limite les appels à cette API à la carte, aux horaires et aux réservations. Le contrôle des origines sur l’API reste nécessaire.

Le build public copie aussi `site.webmanifest` vers `manifest.webmanifest` pour écraser le manifeste historique du personnel lors du transfert. Après publication, vérifier les deux URL et purger leur cache si une ancienne version est encore servie.

Servir le manifeste avec le type `application/manifest+json`. Rediriger la variante www vers le domaine canonique en conservant le chemin. Sur le sous-domaine du personnel, ajouter `X-Robots-Tag: noindex, nofollow`. Le fichier robots de la PWA autorise la lecture de cette directive. L’authentification reste indispensable.

Après publication, GitHub Actions vérifie les URL publiques, leur langue, leur balise canonique et leurs liens entre versions à partir des réponses HTTP publiques. Pour relancer ce contrôle, exécuter `node apps/site/verify-build.mjs --published` depuis la racine du dépôt. Lorsque le contrôle passe, soumettre `https://ladenreesavoyarde.fr/sitemap.xml` aux consoles de recherche. Les coordonnées et les descriptions sont celles du site. Vérifier leur cohérence avec la fiche établissement.
