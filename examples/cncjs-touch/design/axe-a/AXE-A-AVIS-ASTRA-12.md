# Axe A, contre-avis n° 12 d’Astra (lots L2 et L3, après correction du danger de l’avis 11)

Relecture de `e1891fce..816fcfad`, branche `feat/axe-A`, en lecture seule. **Le danger de l’avis 11 est fermé sur les reproductions.**

**Danger (bloque l'installation)**

Aucun danger confirmé dans ce correctif.

Les **quatre cas bloc** — `error:15` / `error:20`, A absent / revenu — n’écrivent plus aucun mouvement après l’erreur. Le retrait `G53 G1 Z-23 F500` ne part plus. Seul subsiste `G0` sans coordonnées, pour restaurer le mode ; le motif carte est conservé.

**À corriger avant l'installation**

Aucun défaut logiciel supplémentaire confirmé dans le périmètre relu.

**Remarques**

- **22 contre-épreuves rejouées indépendamment** avec le vrai parseur : bloc, plaque, cadrages laser/CNC, A absent/revenu/stable, attente sans nouveau M5 et erreur après résolution de l’attente. Toutes terminent sans nouveau mouvement.
- **Comparaison des modules avec `41b059c1` : aucun mouvement supplémentaire dans ces 22 scénarios.** Les quatre cadrages avec A stable écrivaient encore une ligne dans cette référence ; HEAD les arrête.
- **Chemins sans erreur préservés.** Les cycles complets bloc, plaque et cadrages gardent leurs commandes et leur ordre. Avec le réglage A absent, les comparaisons confirment le comportement historique, y compris lorsque les rapports A varient.
- **Arrêts préservés.** Pause, arrêt, arrêt broche et interruptions des cadrages conservent leurs effets ; aucune reprise tardive constatée. Les nouveaux écouteurs sont retirés en fin de cadrage.
- **24 suites historiques : 929 tests réussis**, sans modifier leurs assertions. Les suites nécessitant des fichiers temporaires restent non exécutées dans cet environnement strictement en lecture seule.
- Arbre git resté propre, aucun contact machine. Cette relecture ne valide ni les essais matériels T4/T8 ni le rendu tactile sur la tablette.

**VERDICT : à réaliser**

