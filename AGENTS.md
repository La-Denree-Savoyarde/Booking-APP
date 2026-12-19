# Carte du front · La Denrée Savoyarde

Commence par le parcours concerné. Avant de modifier un module partagé, vérifie ses utilisateurs dans les deux applications avec `pnpm graph <fichier>`. Si tu déplaces un point d’entrée ou un test cité ici, mets à jour cette carte.

## Imports principaux

Chaque flèche va du fichier qui importe vers sa dépendance. Les points de départ sont [le site](apps/site/src/main.ts) et [la PWA](apps/pwa/src/main.ts). Les chemins `shared/` désignent [packages/shared](packages/shared).

```mermaid
flowchart LR
  site["Site · main.ts"] --> restaurant["Restaurant.vue"]
  restaurant --> home["RestaurantHome.vue"]
  restaurant --> dishes["RestaurantMenu.vue"]
  site --> publicBooking["PublicBooking.vue"]
  home --> slots["availability.ts"]
  publicBooking --> availability["useBookingAvailability.ts"]
  availability --> slots
  availability --> clock["shared/useMinuteClock.ts"]
  home --> clock
  publicBooking --> publicApi["site/src/reservations.ts"]
  slots --> rules["shared/booking.ts"]
  publicApi --> rules
  dishes --> order["shared/menuOrder.ts"]

  pwa["PWA · main.ts"] --> shell["App.vue"]
  shell --> idle["idle.ts"]
  shell --> menu["MenuAdmin.vue"]
  menu --> sections["useMenuSections.ts"]
  menu --> photos["useDishPhoto.ts"]
  menu --> dishList["DishList.vue"]
  dishList --> thumbnails["DishThumbnail.vue"]
  thumbnails --> idle
  menu --> visibility["useDishVisibility.ts"]
  visibility --> dishApi["pwa/src/menuApi.ts"]
  menu --> form["useDishForm.ts"]
  form --> order
  menu --> order
  dishList --> actions["DishActions.vue"]
  menu --> deletion["HoldDelete.vue"]
  menu --> loading["shared/LoadingRows.vue"]
  dishes --> loading
  shell --> calendar["ReservationCalendar.vue"]
  calendar --> calendarState["useReservationCalendar.ts"]
  calendarState --> days["dayCache.ts"]
  calendarState --> clock
  calendar --> staffApi["pwa/src/reservations.ts"]
  calendar --> lookup["CalendarSearch.vue"]
  calendar --> service["DailyService.vue"]
  calendar --> tabs["SegmentedControl.vue"]
  service --> tabs
  service --> overview["serviceOverview.ts"]
  service --> search["BookingSearch.vue"]
  lookup --> search
  lookup --> matching["bookingSearch.ts"]
  days --> matching
  service --> matching
  calendar --> manual["ManualReservationForm.vue"]
  manual --> matching
  manual --> feedback["shared/BookingFeedback.vue"]
  publicBooking --> feedback
  shell --> updates["usePwa.ts"]
  site --> base["shared/base.css"]
  pwa --> base
  base --> motion["shared/motion.css"]
  staffApi --> rules
  shell --> hours["ScheduleAdmin.vue"]
  hours --> clock
  shell --> session["useStaffSession.ts"]
  hours --> publication["useSchedulePublication.ts"]
  publication --> adminApi["bookingApi.ts"]
  session --> adminApi
  adminApi --> transport["shared/api.ts"]
  staffApi --> transport
  publicApi --> transport
```

## Où travailler

Les vues sont dans `src/views/`, les composants dans `src/components/` et les modules TypeScript dans `src/` de chaque application. Les tests unitaires des **deux** applications sont dans [apps/pwa/tests](apps/pwa/tests). La dernière colonne donne leur nom avant `.test.mjs` ou un filtre Playwright entre guillemets.

| Parcours | Point d’entrée | À suivre | Tests ciblés |
| --- | --- | --- | --- |
| Accueil, FAQ, mentions, langues | [Restaurant](apps/site/src/views/Restaurant.vue), [SiteInformation](apps/site/src/views/SiteInformation.vue) | [routes](apps/site/src/routes.ts), [seo](apps/site/src/seo.ts), [publicLanguage](apps/site/src/publicLanguage.ts), [contact](apps/site/src/contact.ts) | « bilingual FAQ » et build |
| Réserver, annuler, reçu | [PublicBooking](apps/site/src/views/PublicBooking.vue) | [chargement des horaires](apps/site/src/useBookingAvailability.ts), [disponibilités](apps/site/src/availability.ts), [réservations du site](apps/site/src/reservations.ts), [composants Booking et Turnstile](apps/site/src/components), [bookingCalendar](apps/site/src/bookingCalendar.ts) | bookings, dates, « sitting », « receipt » |
| Carte publique et édition des plats | [RestaurantMenu](apps/site/src/views/RestaurantMenu.vue), [MenuAdmin](apps/pwa/src/views/MenuAdmin.vue) | [lecture publique](packages/shared/menuApi.ts), [fiche du plat et prix](apps/pwa/src/useDishForm.ts), [écriture PWA](apps/pwa/src/menuApi.ts), [ordre](packages/shared/menuOrder.ts), [rubriques](packages/shared/menuSections.ts), [photos](apps/pwa/src/useDishPhoto.ts) | menu, panel, « photo » |
| Connexion, rôles, mode hors ligne | [App](apps/pwa/src/App.vue), [LoginAdmin](apps/pwa/src/views/LoginAdmin.vue) | [useStaffSession](apps/pwa/src/useStaffSession.ts), [bookingApi](apps/pwa/src/bookingApi.ts), [usePwa](apps/pwa/src/usePwa.ts), [service worker](apps/pwa/vite.config.ts) | « second factor », « employee », « installed app » |
| Calendrier, téléphone, service | [ReservationCalendar](apps/pwa/src/views/ReservationCalendar.vue) | [useReservationCalendar](apps/pwa/src/useReservationCalendar.ts), [dayCache](apps/pwa/src/dayCache.ts), [statuts et compteurs](apps/pwa/src/reservationSummary.ts), [DailyService](apps/pwa/src/components/DailyService.vue), [ManualReservationForm](apps/pwa/src/components/ManualReservationForm.vue), [réservations PWA](apps/pwa/src/reservations.ts) | reservation-demo, bookings, « calendar caching », « rejected reservations » |
| Horaires, fermetures, saison | [ScheduleAdmin](apps/pwa/src/views/ScheduleAdmin.vue) | [publication](apps/pwa/src/useSchedulePublication.ts), [schedule](apps/pwa/src/schedule.ts), [season](packages/shared/season.ts), [créneaux](packages/shared/booking.ts), [dates à Paris](packages/shared/dates.ts) | weekly-hours, season, panel, bookings, « published sittings », « staff booking respects » |
| Styles, mobile, clavier | [base commune](packages/shared/base.css) | [restaurant.css](apps/site/src/assets/restaurant.css), [adminForms.css](apps/pwa/src/adminForms.css), [viewport](packages/shared/viewport.ts), [calendarKeys](packages/shared/calendarKeys.ts) | [test visuel](tests/visual.spec.mjs), « responsive layouts » |
| Pré-rendu et images | [prerender](apps/site/prerender.mjs), [images](scripts/images.mjs) | [render](apps/site/render.mjs), [snapshot](apps/site/src/snapshot.ts), [verify-build](apps/site/verify-build.mjs). Le build génère `dist/` et `src/pictures.json`. | build |

## Parcours transversaux

- Sur Android, [App](apps/pwa/src/App.vue) mémorise le défilement par onglet pendant la session. [idle](apps/pwa/src/idle.ts) permet de préparer les écrans autorisés et les [miniatures](apps/pwa/src/components/DishThumbnail.vue) quand le navigateur est disponible. La fiche du plat conserve la photo d’origine. Tester « idle preload » et « large dish images ».
- Au retour sur [Carte](apps/pwa/src/views/MenuAdmin.vue), les plats restent utilisables. Si la dernière lecture date d’au moins 30 secondes, la PWA vérifie les changements en arrière-plan. La [liste](apps/pwa/src/components/DishList.vue) réutilise les lignes inchangées. Les interrupteurs peuvent partager une vérification encore en cours. Chaque plat conserve son propre enregistrement. Tester « menu returns », « concurrent dish switches », « tab switches keep filters » et « a late menu refresh ».
- Le [calendrier](apps/pwa/src/useReservationCalendar.ts) demande d’abord le jour choisi et limite les lectures à quatre en parallèle. Le [cache par jour](apps/pwa/src/dayCache.ts) prépare les [clés de recherche](apps/pwa/src/bookingSearch.ts). Les [plats](apps/pwa/src/useMenuSections.ts) ont leur propre index. Tester « selected day is usable » et « mobile search bounds ».

- Le [calendrier](apps/pwa/src/views/ReservationCalendar.vue) regroupe les heures publiées et déjà réservées en Journée, Midi et Soir selon [isEveningSitting](apps/pwa/src/schedule.ts). Le choix de l’heure reste disponible pour un service à plusieurs créneaux. Tester « calendar skeleton ».
- La [recherche du calendrier](apps/pwa/src/components/CalendarSearch.vue) parcourt uniquement les jours déjà en mémoire pour la session. Le [mode service](apps/pwa/src/components/DailyService.vue) reste limité au jour de Paris. Les deux écrans utilisent la [recherche extensible](apps/pwa/src/components/BookingSearch.vue) et le [sélecteur](apps/pwa/src/components/SegmentedControl.vue). Le [regroupement par table](apps/pwa/src/serviceOverview.ts) garde les réservations sans table. Tests [service](apps/pwa/tests/service.test.mjs), « calendar search » et « service overview ».
- La [saisie au téléphone](apps/pwa/src/components/ManualReservationForm.vue) vérifie le jour soumis après une création incertaine. La [comparaison](apps/pwa/src/bookingSearch.ts) signale les correspondances possibles. Aucun renvoi automatique. Tester « a lost phone response ».
- Les [actions sur un plat](apps/pwa/src/components/DishActions.vue) ouvrent la fiche avant toute [suppression](apps/pwa/src/components/HoldDelete.vue). Tester « dish actions » et « admin removes only ».
- La [visibilité des plats](apps/pwa/src/useDishVisibility.ts) est suivie par identifiant. Le bouton réagit dès le toucher, la liste et les filtres changent après confirmation. Préserver la relecture avant le PUT complet et vérifier une réponse perdue sans renvoyer le PUT. Tester « slow visibility save » et « visibility rolls back ».
- La [navigation de la PWA](apps/pwa/src/App.vue) déplace le fond vert entre les liens accessibles au rôle connecté. La surbrillance tactile native est transparente dans la PWA et le focus clavier reste visible. Tester « navigation slides » et « employee cannot ».
- Les [animations](packages/shared/motion.css), [indicateurs de chargement](packages/shared/LoadingRows.vue) et [retours de réservation](packages/shared/BookingFeedback.vue) sont partagés. Tester « calendar skeleton » et « motion preferences ». Pour les [mises à jour entre onglets](apps/pwa/src/usePwa.ts), lancer les [scénarios avec service worker](tests/pwa-update.spec.mjs).

## Vérifier l’impact

Depuis la racine du dépôt front, avec Node 24 et les dépendances installées.

- `pnpm graph booking.ts` affiche les imports et les utilisateurs directs. Pour un homonyme, précise le chemin, par exemple `pnpm graph apps/site/src/reservations.ts`.
- `node scripts/graph.mjs --json` donne le graphe complet des imports locaux des deux `src/`, de `packages/shared/` et de `apps/site/render.mjs`, types inclus. Les événements, les injections Vue, les ressources générées et les tests restent hors graphe.
- `node --test apps/pwa/tests/bookings.test.mjs` lance un fichier ciblé. `pnpm check` lance ESLint, Knip, Prettier, les contrôles TypeScript, la vérification de cette carte et les tests unitaires.
- `pnpm check:graph` vérifie les flèches, les chemins, les tests cités et les cycles entre modules à l’exécution. Il compile aussi les modèles Vue pour valider les expressions des boutons. Les imports de types restent visibles dans le graphe complet.
- `pnpm exec playwright test tests/performance.spec.mjs` lance les [scénarios mobiles](tests/performance.spec.mjs) après le build. Le cas de charge simule 200 plats, 700 réservations, 300 ms de délai et un processeur ralenti quatre fois sous Chromium.
- Pour les cas limites, cible « an open booking expires », « a phone booking », « completed reservations », « a service refresh removes », « a failed calendar day » ou « the staff preview matches ». Le test unitaire [graph](apps/pwa/tests/graph.test.mjs) vérifie la détection des cycles.
- Après un [build hors ligne](README.md#vérifier-le-front-sans-joindre-lapi), `pnpm exec playwright test --project=chromium -g "calendar caching"` cible un parcours. Les [scénarios](tests/restaurant.spec.mjs) utilisent [des réponses simulées](tests/fixture.mjs). `pnpm test:e2e` lance la suite complète.
