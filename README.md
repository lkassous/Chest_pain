# Chest Pain Assistant

Application web documentaire dÃ©diÃ©e Ã  la douleur thoracique, conÃ§ue pour les infirmiers et les Ã©tudiants en sciences infirmiÃ¨res. Elle aide Ã  retrouver, synthÃ©tiser et citer des sources ; elle ne rÃ©alise pas de diagnostic et ne remplace ni lâ€™Ã©valuation clinique, ni les protocoles locaux, ni le jugement professionnel.

## FonctionnalitÃ©s MVP

- AccÃ¨s infirmier au chatbot sans compte.
- Les Ã©changes publics restent en mÃ©moire dans lâ€™onglet et ne sont pas enregistrÃ©s aprÃ¨s sa fermeture.
- RÃ©ponses documentaires et citations vÃ©rifiables via les sources choisies par le backend.
- Connexion rÃ©servÃ©e aux administrateurs pour consulter les statistiques.
- Recherche multi-source, extraction sÃ©curisÃ©e et fournisseurs dâ€™IA configurables selon le mode.
- Mode mock local gratuit : rÃ©ponses et sources simulÃ©es, sans appel externe.

## Architecture

```text
Angular 20
  â†’ NestJS API
    â†’ Search (Brave + PubMed/NCBI + Europe PMC) â†’ content extraction â†’ AI â†’ citation validation
    â†’ Prisma â†’ PostgreSQL (production)

Mode mock : Angular â†’ NestJS â†’ mock search / mock AI â†’ Prisma â†’ SQLite locale
```

Les clÃ©s et tous les appels Ã  Brave/OpenAI restent exclusivement cÃ´tÃ© NestJS.

## Stack

- Angular 20 standalone, TypeScript et SCSS.
- NestJS 12, JWT, bcrypt, class-validator et Prisma.
- PostgreSQL pour la production ; SQLite uniquement pour le mode mock local.
- Recherche Internet par Brave Search, PubMed (NCBI E-utilities) et Europe PMC ; OpenAI Responses API reste rÃ©servÃ©e au mode production.

## Installation

```bash
cd backend
npm install

cd ../frontend
npm install
```

Copiez ensuite `backend/.env.example` vers `backend/.env`. Ce dernier fichier est ignorÃ© par Git.

## Mode mock gratuit

Le mode mock ne contacte ni Brave, ni OpenAI, ni les pages Web externes.

```env
# backend/.env
APP_MODE="mock"
MOCK_DATABASE_URL="file:./prisma/dev.mock.db"
JWT_SECRET="<configure-a-local-secret>"
JWT_EXPIRES_IN="1d"
FRONTEND_URL="http://localhost:4200"
```

Lancement complet du backend mock, sans rÃ©initialiser la base existante :

```bash
cd backend
npm run dev:mock
```

RÃ©initialisation volontaire des donnÃ©es fictives uniquement :

```bash
cd backend
npm run mock:reset
```

Compte administrateur DEMO exclusivement destinÃ© Ã  SQLite mock :

| RÃ´le | Email | Mot de passe |
| --- | --- | --- |
| Administrateur | `admin@demo.local` | `DemoAdmin123!` |

Les infirmiers nâ€™ont pas besoin dâ€™un compte pour utiliser le chatbot.

## DÃ©ploiement hybride

Le dÃ©ploiement conseillÃ© pour les essais rÃ©els conserve `APP_MODE="hybrid"` : les recherches utilisent les sources Web (PubMed/NCBI, Europe PMC et Brave si une clÃ© est fournie) et Ollama produit la synthÃ¨se localement. La prÃ©paration Docker Compose, le schÃ©ma PostgreSQL, les migrations et le premier compte administrateur sont dÃ©crits dans [docs/DEPLOYMENT_HYBRID.md](docs/DEPLOYMENT_HYBRID.md).

Pour dÃ©ployer, utilisez `npm run prisma:migrate:deploy` sur les migrations versionnÃ©es. En dÃ©veloppement, crÃ©ez une nouvelle migration avec `npx prisma migrate dev --config prisma.config.ts --name nom_de_migration`. Le mode `production` avec OpenAI reste disponible, mais il n'est pas requis pour le dÃ©ploiement hybride.

## Recherche Internet avec le modÃ¨le local

`APP_MODE="hybrid"` active une recherche multi-source sans appeler OpenAI :

- PubMed via l'API officielle NCBI et Europe PMC apportent des publications biomÃ©dicales et leurs rÃ©sumÃ©s lorsqu'ils sont disponibles ;
- Brave complÃ¨te les rÃ©sultats avec des pages d'organismes mÃ©dicaux si `BRAVE_SEARCH_API_KEY` est configurÃ©e ;
- Ollama reste le fournisseur de gÃ©nÃ©ration local.

En mode hybride, les rÃ©ponses utilisent uniquement le contenu trouvÃ© sur Internet : aucune rÃ©ponse n'est complÃ©tÃ©e depuis le corpus local. Si les sources en ligne Ã©chouent ou sont insuffisantes, l'application le signale.

Le mode `hybrid` utilise PostgreSQL via `DATABASE_URL`. SQLite est rÃ©servÃ© aux modes locaux `mock` et `offline`. Pour utiliser localement les sources Web et Ollama avec PostgreSQL, renseignez `APP_MODE="hybrid"` et une `DATABASE_URL` valide dans `backend/.env`, puis lancez :

```bash
cd backend
npm run dev:hybrid
```

Le mode `mock` reste sans accÃ¨s Internet et `offline` conserve la base documentaire locale pour les essais de dÃ©veloppement. Le mode hybride dÃ©pend de l'accÃ¨s rÃ©seau aux sources et du fonctionnement d'Ollama ; les articles retrouvÃ©s ne sont pas automatiquement des recommandations cliniques.

## Variables dâ€™environnement

`backend/.env.example` recense toutes les variables sans valeur secrÃ¨te :

- `APP_MODE`, `PORT`, `FRONTEND_URL` ;
- `DATABASE_URL`, `MOCK_DATABASE_URL` ;
- `JWT_SECRET`, `JWT_EXPIRES_IN` ;
- `BRAVE_SEARCH_API_KEY`, `BRAVE_SEARCH_ENDPOINT` ;
- `NCBI_CONTACT_EMAIL` (facultatif) ;
- `OPENAI_API_KEY`, `OPENAI_MODEL`.

`npm run config:check` indique uniquement si les variables sont configurÃ©es, sans jamais afficher leurs valeurs.

## Lancement local

```bash
# terminal 1
cd backend
npm run dev:mock

# terminal 2
cd frontend
npm start
```

- Frontend : `http://localhost:4200`
- API : `http://localhost:3000`
- Health check : `http://localhost:3000/health`

## Tests

```bash
cd backend
npm run build
npm run lint
npm test

cd ../frontend
npm run build
npm test -- --watch=false
```

Le frontend ne dÃ©finit pas encore de script lint.

## SÃ©curitÃ© et limites

- Le chat public ne persiste ni le texte des questions ni lâ€™historique ; seuls des compteurs anonymes sont conservÃ©s pour les statistiques.
- Le JWT est rÃ©servÃ© aux administrateurs ; les routes de statistiques vÃ©rifient le rÃ´le ADMIN cÃ´tÃ© backend.
- Validation globale stricte, bcrypt, CORS ciblÃ© et rate limiting du chat public.
- Protection SSRF lors de lâ€™extraction Web ; secrets et API keys restent cÃ´tÃ© serveur.
- Les citations persistÃ©es proviennent uniquement des `SearchResult` validÃ©s cÃ´tÃ© backend.
- Aucune donnÃ©e patient ni dossier mÃ©dical ne doit Ãªtre crÃ©Ã© ou stockÃ©.
- Le JWT est conservÃ© dans `localStorage` pour ce MVP ; une session par cookie `HttpOnly` est recommandÃ©e Ã  terme.

Guides complÃ©mentaires : [architecture](docs/ARCHITECTURE.md), [sÃ©curitÃ©](docs/SECURITY.md), [production](docs/PRODUCTION.md), [scÃ©nario DEMO](docs/DEMO_SCENARIO.md) et [checklist](docs/FINAL_CHECKLIST.md).

La base documentaire locale utilisÃ©e en mode mock est dÃ©crite dans [docs/OFFLINE_KNOWLEDGE_BASE.md](docs/OFFLINE_KNOWLEDGE_BASE.md). Elle permet de tester le chat sans rÃ©seau ; ses rÃ©ponses restent des dÃ©monstrations et ne remplacent pas les sources cliniques actualisÃ©es.

Pour gÃ©nÃ©rer des rÃ©ponses avec un vÃ©ritable modÃ¨le local sans accÃ¨s Internet, consultez [docs/LOCAL_LLM.md](docs/LOCAL_LLM.md). Ollama et `qwen3:4b-instruct` sont dÃ©jÃ  configurÃ©s comme choix de dÃ©part ; `APP_MODE="offline"` active le retrieval local et la gÃ©nÃ©ration locale, tandis que `mock` et `production` gardent leurs fournisseurs respectifs.
