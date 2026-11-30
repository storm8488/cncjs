Relecture de `feat/axe-A@d7e13951`, en donnant priorité au tableau de révision 3. Aucun fichier modifié, aucun accès réseau ou machine. Contre-exemples exécutés uniquement en mémoire.

**Danger (bloque)**

- **Les cercles complets échappent au contrôle XYZ.** Après positionnement X0 Y0, avec G17 et F fixés, `G2 I200 J0` décrit un cercle atteignant X400. Sans mot X/Y/Z, l’analyseur ignore pourtant sa géométrie. Un programme d’indexage conforme au sous-ensemble proposé ressort **`validated`**, malgré un dépassement réel de l’enveloppe du test. Refuser ces arcs dans L4 tant qu’ils ne sont pas correctement analysés. [L4-CONCEPTION.md:54](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:54), [program-check.js:602](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/program-check.js:602).

- **« Aucun mot Y » ne garantit pas Y fixe.** Après `G1 X10 Z0 A90 F100`, `G2 X20 I5 J0` déplace Y jusqu’à +5, sans aucun mot Y. **C2 des avis 13/14 reste ouvert.** Je maintiens les deux contrats, mais recommande de refuser G2/G3 en enroulé, conformément aux arcs linéarisés annoncés pour Aspire. [L4-CONCEPTION.md:12](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:12), [program-check.js:677](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/program-check.js:677).

- **La surveillance omet certaines pertes de qualification/tenue.** Le tableau ne prévoit pas explicitement `holds:false` ni une modification de `qualified103` rendant l’échelle non qualifiée. Une déqualification puis restauration doit laisser `aLost` verrouillé ; la reprise doit également exiger la tenue. **D4/D5 restent partiellement ouverts.** [L4-CONCEPTION.md:11](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:11), [job-service.js:279](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-service.js:279).

**À corriger avant le code**

- **L’affirmation sur le nettoyage est inexacte.** Le contrôleur utilise `lineMode:'stripped'`, qui conserve les espaces internes. Reproduit : `G 2 8` reste cette chaîne envoyée, mais signifie **G28** pour Grbl. Distinguer texte envoyé et texte compact interprété ; appliquer les refus et le calcul A sur ce dernier, sans changer les octets historiques du sender. Les deux passes répondent bien aux contournements par commentaires, sous cette réserve. [L4-CONCEPTION.md:9](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:9), [GrblController.js:410](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/controllers/Grbl/GrblController.js:410).

- **Adapter la preuve L2 au programme.** Son prédicat actuel exige un WCO reçu en **Idle** : un WCO correct reçu en Run/Hold le rend faux. Surveiller la preuve capturée et sa concordance, sans réutiliser cette exigence Idle. Traiter aussi la fin normale : `sender.end` invalide le décalage avant l’arrêt du workflow, ce qui ne doit pas devenir une fausse perte A. [work-offset.js:462](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/work-offset.js:462), [job-service.js:714](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-service.js:714).

- **La minuterie de 1 s peut être retardée.** Une analyse synchrone de fichier peut bloquer la même boucle plusieurs secondes, y compris pendant un programme. Suspendre ces analyses pendant la surveillance A ou les déporter. Ce point de l’avis 9 demeure pertinent. [job-load.js:185](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-load.js:185).

- **Lever les contradictions du nouveau contrat.** L’indexage interdit les mots supplémentaires sur une ligne A, mais T9 contient `G21 G90 G94`. « A seul puis XZA » satisfait la définition donnée de l’enroulé, tout en étant explicitement refusé. Clarifier cette classification et consolider les anciennes prescriptions remplacées, notamment la marge et ses tests. [L4-CONCEPTION.md:12](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:12), [L4-CONCEPTION.md:128](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:128).

**Remarques**

- **L0 : affirmation vraie.** Un programme A peut partir sous les gardes ordinaires ; le signalement n’ajoute aucun blocage. La reprise à une ligne est refusée. [program-check.js:1076](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/program-check.js:1076), [resume.js:581](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/resume.js:581).

- **Plage A : calcul juste** pour G0/G1 absolus avec repère/WCO constants : `A_machine = A + wcoA`. Contrôler aussi la position initiale. Un G0 sans A conserve MPos A. La marge intérieure **0,02°** couvre la tolérance L2 constatée ; comparer sans arrondi d’affichage, avec `−$133 + 0,02 ≤ cible ≤ −0,02`. [L4-CONCEPTION.md:87](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:87).

- **Tenue : exigence raisonnable ici.** `$1=255` lu avec provenance, `holds` après T5 et zéro postérieur constituent un préalable cohérent. T5 constate la tenue au repos, pas le couple sous coupe. Une relecture inchangée doit conserver cette ancienneté. [L4-CONCEPTION.md:95](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:95).

- **Avance : la promesse a été retirée, donc C3 est fermé.** L’ancienne borne exigeait notamment G1, correction 100 %, Y centré/fixe et métrique firmware qualifiée. Le seuil exact serait `360/π ≈ 114,591559 mm`, pas 114,6 ; Ø100 du mandrin ne borne pas la pièce. [L4-CONCEPTION.md:48](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:48).

- **Trois axes : correctement prescrit, pas encore démontré.** Le conditionnement et les rejeux demandés conviennent ; surveiller particulièrement l’extraction commune du nettoyage et les changements de durée/progression. [L4-CONCEPTION.md:124](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:124).

**Bilan des avis 13/14 : non, tout n’est pas fermé.** Repère unique, modes hérités signalés, marge A, avance et prescription trois axes sont traités en conception. Restent la normalisation à préciser, les arcs, la continuité tenue/qualification et le cycle de surveillance. Le défaut des cercles complets préexistait ; les contradictions de classification sont nouvelles en révision 3.

VERDICT : à revoir

