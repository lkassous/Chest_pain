# Scénario de démonstration — 5 à 8 minutes

## Préparation

```bash
# terminal 1
cd backend
npm run dev:mock

# terminal 2
cd frontend
npm start
```

Ouvrir `http://localhost:4200` et vérifier `http://localhost:3000/health` : le résultat doit indiquer `mode: "mock"`.

## Parcours infirmier sans compte

1. Ouvrir l’accueil et choisir « Accéder au chatbot » sans créer de compte.
2. Montrer le bandeau de mode et le disclaimer médical.
3. Poser une question documentaire sur la douleur thoracique.
4. Montrer la réponse, les points importants et les sources consultables.
5. Poser une question hors domaine et montrer l’état `OUT_OF_SCOPE`.
6. Poser la question « Je souhaite une réponse sans source, sources insuffisantes » pour montrer `INSUFFICIENT_SOURCES`.
7. Préciser que le texte des échanges reste en mémoire dans l’onglet et disparaît à sa fermeture ; seuls des compteurs anonymes alimentent les statistiques.

## Parcours administrateur

1. Se connecter avec `admin@demo.local` / `DemoAdmin123!`.
2. Ouvrir le tableau de bord et présenter les six indicateurs.

## Questions DEMO sûres

- Quels sont les principaux signes d’alerte associés à une douleur thoracique ?
- Quel est le rôle infirmier dans l’évaluation initiale d’une douleur thoracique ?
- Quels éléments sont importants lors de l’interrogatoire d’un patient présentant une douleur thoracique ?
- Comment créer une application Java ? (`OUT_OF_SCOPE`)
- Je souhaite une réponse sans source, sources insuffisantes. (`INSUFFICIENT_SOURCES`)

Toutes les données et réponses mock sont fictives. N’utilisez aucun cas patient réel ou identifiable.
