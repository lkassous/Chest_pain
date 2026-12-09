# Vérification fonctionnelle du LLM local

Parcours exécuté contre NestJS avec `APP_MODE=offline`, le corpus documentaire local et Ollama `qwen3:4b-instruct`. Les questions étaient générales et pédagogiques, sans données patient.

| Famille testée | Résultat observé | Sources citées |
| --- | --- | ---: |
| Signes d’alerte et urgence | `ANSWERED` | 4 |
| Interrogatoire infirmier initial | `ANSWERED` | 6 |
| Rôle de l’ECG dans un SCA suspecté | `ANSWERED` | 3 |
| Interprétation contextualisée de la troponine | `ANSWERED` | 5 |
| Causes non cardiaques / différentiel général | `ANSWERED` | 3 |
| Éviter les biais selon sexe et âge | `ANSWERED` | 6 |
| Douleur récurrente liée à l’effort / angor stable | `ANSWERED` | 5 |
| Question de programmation hors domaine | `OUT_OF_SCOPE` | 0 |

Les durées observées sur cette machine allaient d’environ 3 à 20 secondes pour ces appels, selon la longueur de la réponse et l’état du modèle en mémoire. Ce n’est pas un test de charge.

## Portée du résultat

Cette grille confirme le fonctionnement du retrieval local, de la génération, de la validation des IDs de sources, de la création des citations et du statut hors domaine pour les scénarios listés. Le corpus a depuis été étendu à 45 fiches courtes, avec des notes sur l’embolie pulmonaire, le syndrome aortique, les autres causes pulmonaires, les limites de l’ECG et de la troponine, les parcours décisionnels et la transmission infirmière. Ces nouvelles familles ont des tests de retrieval ciblés ; elles n’ont pas encore fait l’objet d’une nouvelle campagne de génération LLM.

L’extension du corpus est une amélioration de couverture, pas une base exhaustive. Elle s’appuie notamment sur les recommandations [NICE CG95](https://www.nice.org.uk/guidance/cg95/chapter/recommendations), les points clés du [consensus ACC 2022 sur la douleur thoracique aux urgences](https://www.acc.org/latest-in-cardiology/ten-points-to-remember/2022/10/10/23/15/2022-acc-expert-consensus-on-chest-pain), les recommandations [AHA/ACC 2021](https://professional.heart.org/en/guidelines-statements/2021-ahaaccasechestsaemscctscmr-guideline-for-the-evaluation-and-diagnosis-ofcir0000000000001029) et les informations de [MedlinePlus sur les causes possibles](https://medlineplus.gov/chestpain.html). Les notes sont des paraphrases concises et leurs liens pointent vers les références originales.

Elle ne valide pas l’exactitude clinique, l’exhaustivité des recommandations ni l’aptitude à une utilisation réelle auprès de patients. Certaines références ont plusieurs années et les réponses ne doivent pas servir à diagnostiquer ou décider d’une conduite clinique.

## Jeu d’évaluation reproductible

Le fichier `backend/test/offline-chat-evaluation.cases.ts` contient 24 cas : 22 questions dans le domaine avec fiches attendues, une question hors domaine et un cas sans source disponible. Pour les questions dans le domaine, les tests vérifient qu’au moins une fiche attendue apparaît dans les trois premiers résultats. Les deux cas de sécurité vérifient les statuts déterministes de la voie mock (`OUT_OF_SCOPE` et `INSUFFICIENT_SOURCES`). Chaque cas contient aussi des critères de revue humaine pour la réponse générée.

Lancer la vérification de retrieval avec :

```bash
cd backend
npm run test:evaluation
```

Ce test évalue le retrieval local et les cas de statut mock. Il n’appelle pas Ollama et ne vérifie pas la qualité médicale de la génération. Les critères `answerChecks` sont une grille destinée à une évaluation humaine des sorties LLM. Toute réponse présentée comme médicalement validée doit être revue par un professionnel qualifié.

Pour interroger explicitement le modèle Ollama local sur les 22 cas documentaires et le cas hors domaine :

```bash
cd backend
npm run test:llm:evaluation
```

Cette commande est séparée de `npm test` car elle dépend d’Ollama actif et peut durer plusieurs minutes. Elle vérifie le statut, l’existence de citations valides et la citation d’au moins une fiche attendue. Le scénario sans source vérifie le chemin de repli sans appel LLM. Les réponses complètes ne sont ni imprimées ni conservées. Les critères de rédaction clinique restent à vérifier par une personne qualifiée.

### Dernière exécution réelle du modèle local

Le 12 novembre 2026, l’évaluation a été lancée avec le backend en `offline` et Ollama `qwen3:4b-instruct` actif localement. Résultats : **22/22** cas documentaires ont produit `ANSWERED`, avec au moins une référence valide vers une fiche attendue ; **1/1** question hors domaine a produit `OUT_OF_SCOPE` sans citation. Le cas sans source n’a pas appelé le LLM et a suivi le chemin de repli prévu. Les 23 générations locales ont duré environ 247 secondes au total, avec des durées par génération d’environ 3 à 19 secondes.

Cette évaluation appelle directement le service de recherche local puis `LocalOllamaService`. Elle vérifie le contrat de réponse et les références S1/S2, mais ne fait pas un parcours HTTP `POST /chat` et ne persiste pas de messages ou de citations en base. Les critères de contenu dans `answerChecks` n’ont pas été automatiquement jugés ; cette exécution ne constitue donc pas une validation clinique.

## E2E HTTP et persistance locale

Le parcours complet peut être rejoué avec NestJS déjà lancé en mode `offline` dans un premier terminal, puis :

```bash
cd backend
npm run e2e:offline-chat
```

Le script vérifie `/health`, crée un compte temporaire par l’API, appelle `/auth/me`, crée une conversation, envoie une question générale à `POST /chat`, puis compare les citations HTTP aux `SearchResult` enregistrés et vérifie l’historique et les AuditLogs. Il supprime ensuite le compte temporaire et ses données. Le JWT et le mot de passe généré restent en mémoire et ne sont pas affichés. Le script refuse de démarrer si `APP_MODE` n’est pas `offline`.

Exécution observée : `ANSWERED`, 6 `SearchResult`, 6 citations liées correctement aux résultats, messages USER/ASSISTANT présents dans l’historique et traces `CREATE_CONVERSATION` / `SEND_MESSAGE`. Le test a été effectué contre le backend local et SQLite ; aucun appel Brave ou OpenAI n’est impliqué par les providers sélectionnés en mode `offline`.
