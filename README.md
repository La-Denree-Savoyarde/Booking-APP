# Booking APP — La Denrée Savoyarde

## Onglet Carte du panel Ionic Vue

Copier `apps/pwa/.env.example` vers `apps/pwa/.env.local` et renseigner `VITE_MENU_API_BASE_URL` avec l’adresse du serveur, préfixe `/api/v1` inclus. L’adresse d’exemple correspond au Swagger local. Depuis la racine, lancer `pnpm install` puis `pnpm dev`.

Dans l’onglet Carte, saisir la clé administrateur du serveur de test. Le panel transmet cette clé dans l’en-tête `X-Admin-Key` documenté par le Swagger et la conserve en mémoire tant que l’onglet est ouvert. La clé ne doit pas être placée dans les variables Vite ni dans le dépôt. Pour des origines différentes, le serveur doit autoriser l’origine du front et l’en-tête `X-Admin-Key` dans sa configuration CORS.

La carte charge les plats visibles et masqués depuis le serveur. L’équipe peut ajouter ou modifier un plat et gérer sa visibilité. Les prix sont saisis en euros, puis envoyés en centimes. Le serveur enregistre le plat et applique la visibilité choisie sur le site public.

Le bouton **Aperçu public** lit directement la route publique `GET /menu` avec le même préfixe d’API et sans clé administrateur. Tant que l’aperçu est ouvert, il est rechargé après l’enregistrement d’un plat ou un changement de visibilité.

Prototype visuel fonctionnel du panel d'administration, en français.

## Livrables

- [index.html](./index.html) — prototype interactif autonome
- [Ecrans.pdf](./Ecrans.pdf) — maquettes responsive avec sommaire
- [Cahier.pdf](./Cahier.pdf) — cahier des charges métier
- [PNG/](./PNG/) — aperçus mobile, tablette et ordinateur
- [Dossier.zip](./Dossier.zip) — archive complète

Les données affichées sont fictives. Le prototype ne contacte aucun serveur et n'envoie aucune notification. Le code de démonstration 2FA est `123456`.

