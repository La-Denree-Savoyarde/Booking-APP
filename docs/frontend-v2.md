# La Denrée Savoyarde · Frontend V2

## Configuration

Le téléphone se modifie dans `apps/site/src/contact.ts`. Saisir les dix chiffres français, zéro compris, puis reconstruire le site pour mettre à jour les pages statiques et les métadonnées. L’adresse de visite, les coordonnées GPS et l’e-mail sont regroupés dans ce fichier. Les adresses légales restent distinctes.

Les services et congés publiés ont priorité. Un message saisonnier est utilisé en l’absence de services. Les vacances de Noël ne sont associées à aucune date fictive. Quand il existe des services réservables après une fermeture, le calendrier s’ouvre sur le premier mois réservable. L’API actuelle ne prend en charge en production que les débuts de service de midi et de 13 h 30. Elle vérifie la capacité à l’envoi de la demande.

Les fichiers `apps/site/src/assets/dishes/<identifiant-du-plat>.jpg` sont associés au plat par identifiant. PNG, JPEG, WebP et AVIF sont acceptés. Le démarrage du serveur de développement et la compilation lancent `scripts/images.mjs`. Redémarrer le serveur après l’ajout d’une image. La génération de variantes utilise les images de référence actuelles et leurs cadrages CSS. Pour de véritables photos de l’accueil, revoir les cadrages des classes hero-photo, fondue et cheese. Les futures URL photo_url ont priorité sur les ressources locales.

Les photos prises dans la fiche administrateur sont des essais en mémoire. Elles disparaissent au rechargement, à la déconnexion ou au changement de compte. L’aperçu public de l’app les superpose aux plats visibles. Aucune écriture de photo ne part vers l’API. Les [propositions pour le serveur](backend-proposals.md) détaillent le stockage nécessaire.

## Contrôles reproductibles

Avec Node 24 et la version de pnpm du dépôt, exécuter à la racine de Booking-APP les commandes suivantes.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
pnpm exec playwright install chromium firefox webkit
pnpm test:e2e
pnpm audit:front
```

La suite Playwright utilise des réponses API simulées. Les réservations, les comptes et les publications de test restent locaux. Le parcours de réservation utilise un serveur de développement avec un widget de test. Les tests de dimensions utilisent les builds de production. Les contrôles Axe portent sur les écrans principaux sous Chromium. L’inspection du cache du service worker est limitée à Chromium.

L’audit démarre les serveurs de prévisualisation sur les ports 5493 et 5494. Il mesure le JavaScript réellement demandé au premier affichage avec compression gzip locale. Le budget des images inclut toute la page, y compris les images différées, pour deux largeurs à densité 2. Lighthouse teste l’accueil, la carte et le démarrage de l’application. Les budgets de performance, LCP et CLS portent sur la médiane de trois passages. L’accessibilité et le référencement public sont contrôlés à chaque passage. Le référencement de l’espace privé est volontairement désactivé. Les rapports sont écrits dans `.lighthouse/` et conservés en CI.

## Bilan local du 12 décembre 2026

Les builds Vue et les vérifications des dix pages pré-rendues passent. Les 16 tests initiaux passent, ainsi que 34 exécutions Playwright sur Chromium, Firefox et WebKit. Les deux exécutions du test de démarrage hors ligne sur Firefox et WebKit sont ignorées. Axe ne signale aucune violation grave ou critique sur les quatre écrans contrôlés. Ce résultat ne certifie pas à lui seul la conformité WCAG.

| Ressource | Référence fournie | Mesure V2 | Budget |
| --- | ---: | ---: | ---: |
| Images de l’accueil | 1,36 Mo | 279 Ko en 390 px et 308 Ko en 1440 px | < 500 Ko |
| JavaScript initial du site, gzip | 208 Ko | 57,2 Ko | < 100 Ko |
| JavaScript de l’agenda connecté, gzip | 230 Ko | 60 Ko | < 130 Ko |

| Lighthouse mobile | Performance sur trois essais | Médiane | LCP médian | CLS médian | Accessibilité | SEO |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Accueil | 99, 84, 91 | 91 | 1,82 s | 0,036 | 100 | 100 |
| Carte | 95, 98, 88 | 95 | 1,67 s | 0,048 | 100 | 100 |
| Démarrage de la PWA | 91, 95, 98 | 95 | 2,44 s | 0 | 100 | 54, espace privé non indexé |

Les médianes sont dans les budgets. Deux passages sur le site ont obtenu moins de 90 en performance et le LCP du premier lancement de l’app a atteint 2,53 s. La carte à cinquante photos est testée séparément avec des images de démonstration. Il faudra refaire les mesures avec les fichiers définitifs.

## Contrôles avant mise en ligne

- Sur iPhone avec et sans îlot, examiner Safari avec les barres ouvertes et réduites, puis l’app installée. Vérifier les couleurs, les marges, le clavier, la rotation et le dernier élément accessible au-dessus de la navigation.
- Sur Android et iPad, contrôler le clavier, le texte agrandi, le lancement depuis l’icône et le maintien de l’écran pendant le service.
- Faire une réservation de test avec VoiceOver puis TalkBack, corriger les coordonnées, partager la confirmation et importer le calendrier. Vérifier aussi la caméra et le choix de photos sur téléphone.
- Tester deux versions successives sur un environnement de préproduction. Vérifier la proposition de mise à jour avec une fiche ouverte, puis l’activation volontaire et le nettoyage des anciens fichiers.
- Contrôler le 75e percentile de l’INP avec les données d’usage réelles disponibles après déploiement. Un audit local ne mesure pas cet indicateur terrain.
