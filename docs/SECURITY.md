# Sécurité

## Contrôles actuels

- Mots de passe hashés avec bcrypt ; aucun mot de passe ni hash dans les réponses HTTP.
- JWT signé avec `JWT_SECRET`, expiration configurée et validation de l’utilisateur à chaque requête.
- Les comptes désactivés ne peuvent plus se connecter ni utiliser un JWT déjà émis.
- L’authentification et l’émission des JWT sont réservées aux comptes ADMIN ; `JwtAuthGuard`, `RolesGuard` et `@Roles(ADMIN)` protègent les statistiques côté backend.
- Le chat infirmier est public mais limité à 10 requêtes/minute ; le texte et l’historique des échanges publics ne sont pas persistés. Les compteurs d’usage ne contiennent ni question ni identifiant de session.
- `ValidationPipe` active `transform`, `whitelist` et `forbidNonWhitelisted`.
- CORS limité à `FRONTEND_URL`, Helmet et rate limit en mémoire.
- Le rate limit est plus strict sur connexion et chat public : 10 requêtes/minute par client ; le seuil global est 60/minute.
- L’extracteur Web impose HTTP(S), DNS/IP sûrs, redirections validées, timeout, taille maximale et aucun cookie/credential.
- Le prompt sépare les instructions du contenu Web non fiable ; le backend valide les citations et leurs URLs.

## Secrets et Git

`.env`, fichiers SQLite, clés et logs sont ignorés. Les valeurs ne sont pas journalisées. `config:check` affiche seulement « configured » ou « missing ».

## Limites connues

Le JWT est conservé dans `localStorage` pour le MVP. En production, privilégier une stratégie de session sécurisée par cookies `HttpOnly`, HTTPS, une politique de rate limit distribuée et un monitoring centralisé. Aucun contrôle applicatif ne rend l’outil apte au diagnostic médical.
