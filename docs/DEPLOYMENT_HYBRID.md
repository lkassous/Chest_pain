# Déploiement hybride sur un serveur

Cette configuration prépare un déploiement mono-serveur avec Docker Compose : Angular, NestJS, PostgreSQL et Ollama. Le mode reste `hybrid` : le backend recherche des sources Web et Ollama produit les réponses. La clé Brave reste côté serveur et est facultative lorsque PubMed/NCBI et Europe PMC suffisent.

## Architecture de déploiement

- Prisma 7 génère séparément le client PostgreSQL (`hybrid`/`production`) et le client SQLite (`mock`/`offline`). Le build Docker compile les deux emplacements sans les écraser.
- `PrismaService` utilise l’adaptateur `pg` en mode hybride/production et `better-sqlite3` en mode mock/offline.
- `prisma.config.ts` fournit la configuration PostgreSQL et le chemin des migrations. `prisma.mock.config.ts` configure uniquement SQLite.
- Le build Docker génère les clients avant NestJS ; le conteneur applique les migrations PostgreSQL versionnées avant le démarrage.
- Nginx sert Angular, redirige `/api/*` vers NestJS et renvoie les routes Angular vers `index.html`.
- PostgreSQL et Ollama restent sur le réseau Docker privé ; seul le port HTTP du frontend est publié sur `127.0.0.1` pour le reverse proxy HTTPS.
- Le proxy NestJS est configuré pour deux sauts (`TRUST_PROXY_HOPS=2`) : proxy HTTPS de l’hôte puis Nginx. Ajustez cette valeur à votre chaîne de proxy et remplacez les en-têtes `X-Forwarded-*` fournis par le client.
- Les données PostgreSQL et les modèles Ollama survivent aux redémarrages dans les volumes Docker. Le volume ne remplace pas une sauvegarde.
- Le démarrage ne crée pas de compte administrateur. Celui-ci est créé par une commande ponctuelle.

## Prérequis serveur

Utilisez un serveur Linux avec Docker Engine et Docker Compose, un domaine pointant vers le serveur et un reverse proxy qui fournit HTTPS. N’exposez pas PostgreSQL, Ollama ni le port NestJS. Ouvrez uniquement SSH contrôlé et les ports utilisés par le proxy.

Depuis la racine du dépôt :

```bash
cp deploy/.env.example deploy/.env
chmod 600 deploy/.env
```

Renseignez le domaine public dans `deploy/.env`. Remplacez `POSTGRES_PASSWORD` par une valeur hexadécimale aléatoire d’au moins 32 octets et `JWT_SECRET` par une autre valeur hexadécimale aléatoire de même taille. Le format hexadécimal évite les caractères qui compliqueraient l’URL PostgreSQL composée par Docker Compose. Ne copiez jamais ces secrets dans Git ou dans un ticket.

`OLLAMA_IMAGE` est épinglée à une version. Choisissez et testez un tag, puis gardez-le identique pendant le déploiement.

Vérifiez la configuration sans afficher ses valeurs :

```bash
cd backend
node --env-file=../deploy/.env scripts/check-deployment-config.mjs
cd ..
```

Le contrôle doit indiquer `configured` pour le mode, la base, le secret JWT, le frontend et Ollama. `BRAVE_SEARCH_API_KEY` est facultative ; PubMed/NCBI et Europe PMC sont interrogés indépendamment.

## Démarrer l’application

```bash
docker compose --env-file deploy/.env -f deploy/compose.yaml up --build -d
docker compose --env-file deploy/.env -f deploy/compose.yaml ps
```

La première création du conteneur démarre Ollama, mais le modèle n’est pas inclus dans l’image. Téléchargez-le une fois :

```bash
docker compose --env-file deploy/.env -f deploy/compose.yaml exec ollama ollama pull qwen3:4b-instruct
```

Le modèle local consomme de la mémoire et des ressources CPU/GPU ; les performances dépendent du serveur. Documentation : [Ollama Docker](https://ollama.com/blog/ollama-is-now-available-as-an-official-docker-image).

Le frontend écoute par défaut sur `127.0.0.1:8080`. Configurez le reverse proxy HTTPS vers ce port. `FRONTEND_URL` doit être l’origine publique exacte, par exemple `https://app.example.com`, sans chemin. Les requêtes API du navigateur passent par le même domaine sous `/api`.

Pour un test local Windows si le port `8080` est occupé, configurez `HTTP_PORT=8081` et `FRONTEND_URL=http://localhost:8081` dans `deploy/.env`, puis ouvrez `http://localhost:8081`. Le HTTP est réservé aux tests locaux ; le serveur public doit utiliser HTTPS.

Contrôles après démarrage :

```bash
curl -fsS https://app.example.com/api/health
docker compose --env-file deploy/.env -f deploy/compose.yaml logs --tail=100 backend
```

`/health` retourne seulement l’état et le mode. Il ne garantit pas que le modèle Ollama est chargé ni que les fournisseurs Web sont joignables ; testez une question générale après le téléchargement du modèle.

## Créer le premier administrateur

Après le démarrage, depuis la racine du dépôt sur le serveur :

```bash
bash deploy/bootstrap-admin.sh
```

Le script demande l’adresse, le prénom, le nom et un mot de passe masqué deux fois. Il n’accepte que PostgreSQL en mode `hybrid` ou `production`, exige un mot de passe d’au moins 14 caractères et refuse de modifier un compte existant. Il n’enregistre pas le mot de passe dans les logs ou dans `deploy/.env`.

## Mises à jour et migrations

Conservez chaque migration Prisma dans Git. Pour faire évoluer le modèle, créez d’abord une migration dans l’environnement de développement :

```bash
cd backend
npx prisma migrate dev --config prisma.config.ts --name nom_de_migration
```

Committez le dossier de migration puis reconstruisez sur le serveur :

```bash
docker compose --env-file deploy/.env -f deploy/compose.yaml up --build -d
```

Le conteneur exécute `prisma migrate deploy` avant NestJS. Cette configuration convient à une seule instance backend. Pour plusieurs réplicas, lancez la migration une seule fois comme tâche de release avant de démarrer les réplicas.

Sauvegardez PostgreSQL hors du serveur et testez régulièrement la restauration. N’exposez pas l’API Ollama et ne transmettez pas de données patient identifiantes au chatbot.

## Limites avant ouverture publique

- Le rate limiter NestJS est en mémoire et convient à une instance unique ; un stockage partagé sera nécessaire pour plusieurs instances.
- Le JWT administrateur est actuellement stocké dans `localStorage` ; une session par cookie `HttpOnly` est préférable pour une exploitation plus sensible.
- Ce dépôt ne crée ni DNS ni serveur, ne configure pas le reverse proxy HTTPS et ne programme pas les sauvegardes.
- Le mode hybride dépend de l’accès Internet aux sources et du serveur Ollama pour générer les réponses.
