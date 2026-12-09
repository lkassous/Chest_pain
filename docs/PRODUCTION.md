# Passage en production

Pour le déploiement hybride retenu, suivez le guide [Déploiement hybride](DEPLOYMENT_HYBRID.md). Il prépare Angular, NestJS, PostgreSQL et Ollama avec Docker Compose, ainsi que la migration initiale PostgreSQL et la création contrôlée du premier administrateur.

Le schéma PostgreSQL est `backend/prisma/schema.prisma`. Les migrations versionnées sont dans `backend/prisma/migrations/` et doivent être commitées. Les clients Prisma PostgreSQL et SQLite ont des sorties distinctes sous `backend/src/generated/prisma/` et sont générés par `npm run build`. En développement, créez une migration avec `npx prisma migrate dev --config prisma.config.ts --name nom_de_migration` après avoir modifié le schéma. En déploiement, appliquez uniquement les migrations déjà versionnées avec `npm run prisma:migrate:deploy` ; le conteneur utilise `prisma.config.ts`.

Le mode `hybrid` interroge les sources Web depuis NestJS et demande la synthèse à Ollama. Le mode `production` utilise le fournisseur OpenAI existant ; il n'est pas utilisé par la configuration Compose hybride. Les clés API et secrets restent dans le gestionnaire de secrets ou dans le fichier serveur ignoré par Git.

Avant d'ouvrir l'application aux utilisateurs, configurez HTTPS, des sauvegardes PostgreSQL vérifiées, des alertes et un rate limiter partagé si plusieurs instances sont lancées. Le JWT admin est actuellement stocké dans `localStorage`, et le rate limiter est en mémoire ; ces limites sont décrites dans [SECURITY.md](SECURITY.md).
