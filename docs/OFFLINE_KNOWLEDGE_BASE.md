# Base documentaire locale — douleur thoracique

Le backend contient un corpus de développement hors ligne dans `backend/src/search/offline-knowledge-base.ts`. Il regroupe actuellement 30 fiches courtes en français, organisées par mots-clés et thèmes. La recherche mock classe les fiches localement et en transmet jusqu’à six au pipeline de citations. Aucun appel Internet, Brave ou OpenAI n’est nécessaire en mode mock.

Les fiches sont des résumés rédigés pour le projet, pas des copies des textes sources. Les sources officielles restent citées avec leur titre, leur organisme, leur date connue et leur URL. Elles sont référencées ici :

- AHA / ACC, recommandation sur l’évaluation et le diagnostic de la douleur thoracique, 2021 : <https://professional.heart.org/en/guidelines-statements/2021-ahaaccasechestsaemscctscmr-guideline-for-the-evaluation-and-diagnosis-ofcir0000000000001029>
- ESC, recommandations sur les syndromes coronariens aigus, 2023 : <https://www.escardio.org/guidelines/clinical-practice-guidelines/all-esc-practice-guidelines/acute-coronary-syndromes>
- NICE CG95, douleur thoracique d’apparition récente, publiée en 2010 et mise à jour en 2016 : <https://www.nice.org.uk/guidance/cg95/chapter/recommendations>
- NHS, fiche d’information sur la douleur thoracique : <https://www.nhs.uk/symptoms/chest-pain/>
- MedlinePlus, fiche d’information sur la douleur thoracique : <https://medlineplus.gov/chestpain.html>
- NCBI Bookshelf, chapitre sur le recueil infirmier des antécédents : <https://www.ncbi.nlm.nih.gov/books/NBK596721/>

## Limites

- Le contenu est pédagogique et sert à tester recherche, réponses, citations et historique en local. Il ne constitue pas une recommandation clinique validée par l’établissement.
- Certaines recommandations citées ont plusieurs années ; leur date est conservée afin de rendre cette limite visible.
- Le corpus ne contient aucune donnée patient et ne remplace pas les protocoles locaux ou l’évaluation clinique.
- Les URLs de citation exigent une connexion Internet pour ouvrir les pages sources ; le texte des fiches, lui, est local.
- Le provider AI mock reformule de manière déterministe les extraits retrouvés. Il ne s’agit pas d’un LLM et il ne garantit pas une couverture complète du sujet.
- En mode production, Brave/OpenAI continuent de fonctionner comme fournisseurs réels. Le fallback automatique vers le corpus local lors d’une panne Internet n’est pas activé dans cette étape.

## Extension

Ajouter des fiches paraphrasées et sourcées dans `offline-knowledge-base.ts`, avec des mots-clés français et anglais. Vérifier ensuite les questions représentatives dans les tests `mock-search.service.spec.ts`. Avant d’ajouter des procédures, doses, seuils ou arbres décisionnels, vérifier la version applicable des recommandations et faire relire le contenu par une personne qualifiée.
