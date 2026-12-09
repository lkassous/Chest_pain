# Génération locale avec Ollama

Le mode `offline` utilise Ollama sur la machine locale pour générer les réponses. Il combine le modèle local avec la base documentaire française dans `backend/src/search/offline-knowledge-base.ts`.

```env
APP_MODE="offline"
MOCK_DATABASE_URL="file:./prisma/dev.mock.db"
OLLAMA_URL="http://localhost:11434"
OLLAMA_MODEL="qwen3:4b-instruct"
```

Lancer Ollama et vérifier que le modèle est installé :

```powershell
ollama list
ollama run qwen3:4b-instruct
```

Puis lancer l’API :

```powershell
cd backend
npm run dev:offline
```

Le mode `offline` ne contacte ni Brave, ni OpenAI, ni les pages Web. La génération passe par l’API locale Ollama (`http://localhost:11434/api/chat`) et demande une sortie JSON contrainte par schéma. Le backend valide la réponse et filtre les références de sources inconnues avant de créer les citations.

`APP_MODE="mock"` garde le faux générateur pour les tests d’interface. `APP_MODE="production"` garde Brave + extraction Web + OpenAI. Le changement de mode se fait dans `backend/.env`; ne commitez pas ce fichier.

## Limites

Le modèle local installé est un Qwen3 4B quantifié. Il sert à valider le pipeline hors ligne ; sa qualité, sa couverture médicale et sa capacité à suivre des instructions doivent être évaluées sur un jeu de tests, et il ne remplace pas une revue clinique. Les fiches documentaires locales sont limitées et datées ; la réponse doit signaler quand elles ne couvrent pas la question. La première génération peut être lente sur CPU. Les URLs de références sont consultables seulement si Internet est disponible.
