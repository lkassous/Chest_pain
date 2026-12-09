# Backend — Chest Pain Assistant

API NestJS du MVP, exécutée en monolithe modulaire.

## Modules

- `auth` : connexion réservée aux comptes administrateur.
- `chat` : réponses documentaires ; l’accès infirmier public ne nécessite pas de compte.
- `search`, `ai` : recherche, extraction, génération structurée et citations.
- `admin` : statistiques accessibles aux administrateurs uniquement.
- `prisma` : accès aux bases PostgreSQL et SQLite.

## Prisma 7 et bases de données

- `prisma/schema.prisma` décrit PostgreSQL.
- `prisma/schema.mock.prisma` décrit SQLite pour les modes locaux `mock` et `offline`.
- `prisma.config.ts` et `prisma.mock.config.ts` gardent les URLs et migrations séparées.
- Les clients sont générés dans deux répertoires distincts sous `src/generated/prisma/`, puis compilés dans `dist/`.
- `PrismaService` sélectionne SQLite pour `mock`/`offline` et PostgreSQL pour `hybrid`/`production`.
- Les clients Prisma 7 utilisent leurs adaptateurs dédiés : `@prisma/adapter-better-sqlite3` et `@prisma/adapter-pg`.

```bash
npm run prisma:generate:all
npm run prisma:validate:postgres
npm run prisma:validate:mock
npm run prisma:mock:push
npm run prisma:mock:seed
```

Les configurations Prisma fournissent une URL locale de repli uniquement pour `generate` et `validate`. Les commandes de base de données exigent les vraies variables locales. Le réglage de journal Rust présent dans `prisma.mock.config.ts` est limité aux commandes Prisma du schéma SQLite.

`mock:reset` est destructif pour la base SQLite mock uniquement ; ne l’utilisez jamais sur PostgreSQL.

## Modes

### Mode hybride (sources Internet + Ollama)

`APP_MODE=hybrid` utilise PostgreSQL via `DATABASE_URL`, des sources Internet (PubMed/NCBI, Europe PMC et Brave si `BRAVE_SEARCH_API_KEY` est renseignée) et Ollama pour la synthèse. Aucune réponse ne vient du corpus local dans ce mode. Une source indisponible n’empêche pas l’utilisation des autres.

Configurez `.env` puis lancez `npm run dev:hybrid`. PostgreSQL doit être démarré et la migration versionnée appliquée. `NCBI_CONTACT_EMAIL` est facultatif.

### Mode production

`APP_MODE=production` utilise aussi PostgreSQL et les sources Internet, avec le fournisseur OpenAI configuré côté serveur.

### Modes locaux

- `APP_MODE=mock` utilise SQLite et les services de démonstration, sans Brave, OpenAI ni récupération de pages Web.
- `APP_MODE=offline` utilise SQLite, le corpus documentaire local et Ollama.

```bash
npm run dev:mock
npm run dev:offline
```

Le mode mock prépare SQLite et les données de démonstration avant de démarrer NestJS. Le mode offline conserve les données locales existantes et n’effectue pas de seed automatique.

## Migrations PostgreSQL

Après modification de `prisma/schema.prisma`, créez une migration en développement avec :

```bash
npx prisma migrate dev --config prisma.config.ts --name nom_de_migration
```

En déploiement, appliquez uniquement les migrations versionnées :

```bash
npm run prisma:migrate:deploy
```

Le Dockerfile utilise le client PostgreSQL généré dans l’image et applique les migrations avant le démarrage de l’API.

## Endpoints principaux

- `POST /auth/login`, `GET /auth/me` (administrateur)
- `POST /chat/public` (usage infirmier sans compte, sans persistance du texte)
- `GET /admin/stats` (JWT + rôle ADMIN)
- `GET /health`

## Sécurité

Validation stricte des entrées, bcrypt, contrôle `isActive`, guards administrateur, CORS via `FRONTEND_URL`, Helmet, rate limiting en mémoire, protection SSRF de l’extracteur et citations créées depuis les résultats validés côté backend. Les secrets restent dans `.env`, ignoré par Git.
