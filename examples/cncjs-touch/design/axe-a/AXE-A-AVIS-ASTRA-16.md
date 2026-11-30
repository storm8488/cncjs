Relecture de `feat/axe-A@d7e13951`, sans modification, réseau ni action machine. **La révision 4 ferme l’essentiel des avis précédents, mais reste à corriger.**

**Danger (bloque)**

- **La surveillance temporisée reste bloquable.** Le §7 interdit `checkFile` et le chargement, mais oublie `resumePlan`. Pendant un programme A, demander l’aperçu de reprise d’un gros fichier **XYZ** lance encore des analyses synchrones et peut retarder l’arrêt au-delà d’une seconde. Suspendre ce chemin aussi, et revérifier l’interdiction **après chaque attente de lecture**, avant le calcul.  
  [L4-CONCEPTION.md:90](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:90), [job-service.js:2503](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-service.js:2503), [job-load.js:157](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-load.js:157).

- **Verrouiller explicitement la normalisation pour XYZ aussi.** Le texte compact admis par L4 doit alimenter le contrôle XYZ, ou ces syntaxes doivent être refusées. Contre-épreuve exécutée en mémoire : `G0 X-100 A90` donne `outside`, tandis que `G0 X-1 00 A90`, équivalent pour Grbl, donne actuellement **`unknown`, sans blocage**. Les gardes ordinaires le laissent passer. Le §2.1 pourrait déjà viser toute l’analyse : lever cette ambiguïté avec le §5 et ajouter ce test.  
  [L4-CONCEPTION.md:35](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:35), [program-check.js:380](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/program-check.js:380), [job-service.js:1255](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-service.js:1255).

**À corriger avant le code**

- **Perte explicite de WCO A :** ajouter « WCO présent mais A absent/invalide », distinct d’un rapport sans champ WCO. Avec MPos à quatre valeurs et WCO à trois, le code peut conserver `available` malgré `wco:null`. La reprise ne doit donc pas se satisfaire de ce seul état.  
  [L4-CONCEPTION.md:87](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:87), [report-proof.js:221](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/report-proof.js:221), [report-proof.js:317](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/report-proof.js:317).

- **Fin normale en G55…G59 :** M2/M30 rechargent G54. Son WCO peut être rapporté **avant `sender.end`**, pendant l’attente finale, et déclencher un faux `aLost`. Le désarmement prévu ne suffit donc pas à garantir « une fin normale n’est jamais une perte ». Définir cette transition terminale sans désarmer dès l’envoi de M30.  
  [L4-CONCEPTION.md:89](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:89), [job-service.js:715](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-service.js:715), [GrblController.js:1374](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/controllers/Grbl/GrblController.js:1374).

- **Distinguer borne supposée et borne éprouvée.** « La carte borne A » est plus affirmatif que le rapport L2/L3, qui laisse T7 à faire et adopte `[-$133,0]` comme hypothèse conservatrice.  
  [L4-CONCEPTION.md:19](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:19), [L2-L3-RAPPORT.md:11](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L2-L3-RAPPORT.md:11).

**Remarques**

- **L0 : affirmation vraie.** Un programme A **peut** partir sous les gardes ordinaires ; l’avertissement n’ajoute aucun blocage. La reprise à une ligne est refusée.  
  [program-check.js:1076](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/program-check.js:1076), [resume.js:581](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/resume.js:581).

- **Sous-ensemble et Y : position favorable.** Liste blanche globale, arcs interdits, repère unique et deux contrats ferment les contournements explicitement signalés. Enroulé : Y placé avant, puis fixe ; indexage : A séparé des mouvements XYZ. Le G91 hérité avant les premiers XYZ reste couvert par les gardes ordinaires.  
  [L4-CONCEPTION.md:39](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:39), [L4-CONCEPTION.md:51](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:51), [job-service.js:1147](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-service.js:1147).

- **Plage : calcul juste** pour G0/G1 absolus et WCO constant, position initiale comprise. Une ligne sans A conserve MPos A ; un changement de repère est ici interdit. La marge intérieure de **0,02°** couvre la tolérance L2 indiquée ; comparer les valeurs brutes. Cela ne qualifie pas les arrondis internes du firmware.  
  [L4-CONCEPTION.md:64](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:64), [work-offset.js:466](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/work-offset.js:466).

- **Tenue : préalable cohérent, pas excessif.** `$1=255` avec provenance, T5/`holds` et zéro postérieur conviennent. T5 constate la tenue au repos, pas le couple sous coupe.  
  [L4-CONCEPTION.md:78](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:78).

- **Avance : la promesse a été retirée.** La R4 ne dit plus « vitesse de surface ≤ F ». L’ancienne borne exigeait notamment G1, correction 100 %, Y centré/fixe et métrique firmware qualifiée ; seuil exact **360/π ≈ 114,591559 mm**.  
  [L4-CONCEPTION.md:24](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:24), [AXE-A-AVIS-ASTRA-15.md:29](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/AXE-A-AVIS-ASTRA-15.md:29).

- **Trois axes : correctement prescrit, pas encore démontré.** Le conditionnement intégral et les rejeux conviennent ; ils doivent couvrir aussi le nettoyage partagé, la durée et la progression.  
  [L4-CONCEPTION.md:28](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:28), [L4-CONCEPTION.md:105](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:105).

**Bilan des avis 13–15 : non, pas tous fermés.** Repère, arcs, Y, tenue au départ, marge, grammaire et avance sont traités en conception. La minuterie reste incomplètement protégée ; la surveillance WCO et sa fin normale demandent les précisions ci-dessus. La compaction introduit surtout une obligation supplémentaire de cohérence avec XYZ.

VERDICT : à revoir

