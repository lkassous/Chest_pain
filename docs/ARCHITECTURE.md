# Architecture

## Vue d’ensemble

```text
Utilisateur
  → Angular
  → NestJS
  → Search
  → Content Extraction
  → LLM
  → Validation des citations
  → Prisma / base de données
  → Angular
```

## Frontend

Angular 20 standalone fournit un accueil public et le chat sans compte. L’espace administrateur est le seul à utiliser l’authentification JWT. Aucune clé ni requête Brave/OpenAI ne peut provenir du navigateur.

## Backend et base de données

NestJS est un monolithe modulaire. Prisma utilise PostgreSQL via `schema.prisma` en production et SQLite via `schema.mock.prisma` pour la démonstration locale. Les modèles couvrent utilisateurs, conversations, messages, résultats de recherche, citations et audit.

## Recherche, extraction et IA

Le chat public transmet la question et un contexte limité au backend. Les messages, résultats et citations publics restent transitoires ; seuls des événements agrégés sans contenu sont conservés pour les statistiques. Le backend valide les références `S1`, `S2`, etc. à partir des résultats de recherche. Le chat authentifié historique reste disponible côté API pour les usages internes existants.

## Mode mock

`APP_MODE=mock` sélectionne des providers internes. Ils retournent des URLs `example.com/mock`, une réponse marquée « MODE DÉMONSTRATION » et ne font aucun appel externe. Le chat public ne requiert pas de JWT et ne persiste pas les échanges.

## Frontières de sécurité

- Le frontend ne connaît ni clé API ni secret.
- Les contenus Web sont non fiables et ne sont jamais des instructions système.
- Une URL LLM n’est jamais persistée directement.
- Les données administratives sont protégées par JWT et rôle côté NestJS.
- Il n’existe aucun modèle patient ni donnée de santé personnelle.
