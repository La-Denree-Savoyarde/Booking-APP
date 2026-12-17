# Propositions d’évolution de l’API

**Historical proposals.** The staff PWA now uploads and removes photos. See the [current frontend expectations and API examples](./backend-handoff.md) before using the proposals below.

## Photos des plats

Ajouter sous le préfixe de l’API existante les opérations suivantes.

| Route | Responsabilité |
| --- | --- |
| POST /admin/menu/:id/photo | Recevoir le fichier multipart, remplacer la photo du plat et retourner le plat mis à jour. |
| DELETE /admin/menu/:id/photo | Retirer le fichier et son association au plat. |
| GET /menu | Fournir photo_url pour chaque plat visible ayant une photo. |
| GET /admin/menu | Fournir aussi photo_url pour les plats masqués. |

Contrôler le rôle administrateur et l’identifiant du plat sur le serveur à chaque écriture. Vérifier le format réel, les dimensions et le poids, réencoder sans métadonnées EXIF, stocker durablement les variantes et retourner des URL HTTPS versionnées. Retirer les variantes obsolètes au remplacement, à la dépublication et à la suppression. Prévoir une politique pour les brouillons privés. Ajouter les domaines de diffusion à la politique de sécurité du site si nécessaire.

## Réservations

Conserver le filtre date et ajouter GET /api/v1/staff/bookings?from=2026-12-01&to=2026-12-31, bornes inclusives en Europe/Paris. Limiter la plage à 31 jours, conserver les autorisations actuelles et renvoyer toutes les réservations avec booking_date. Documenter les journées vides. Une requête remplacera les sept lectures de la semaine ou les 28 à 31 du mois. Ne pas autoriser de cache HTTP de ces données privées.

## Saisons

Prévoir une semaine type par période avec dates inclusives, gestion des recouvrements et prévisualisation avant publication. Appliquer les fermetures exceptionnelles en premier, puis la période publiée, puis les horaires hebdomadaires par défaut. Rendre les créneaux réservables explicites pour chaque date, y compris les fêtes et les éventuels services du soir. Contrôler la disponibilité à la création de chaque réservation. La simulation de période dans le navigateur demeure locale en attendant ce contrat.
