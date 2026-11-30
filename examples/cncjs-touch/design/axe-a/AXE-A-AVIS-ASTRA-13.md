Revue locale de `d7e13951`, sans modification, réseau ni action machine. **Le plan nécessite des corrections bloquantes.**

**Danger (bloque)**

- **La détection A ne constitue pas une garde sûre.** Reproduit en mémoire : `G0 X['('.length] A90` ne produit aucun signalement rotatif. L’analyse retire les commentaires avant la traduction, le contrôleur fait l’inverse. Les refus d’expressions ne doivent donc pas dépendre d’un A déjà détecté. De même, **B/C seuls échappent au §4** avec la règle « sans A, seulement G28/G30 ». Corriger cette exception.  
  [`program-check.js:56`](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/program-check.js:56), [`GrblController.js:408`](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/controllers/Grbl/GrblController.js:408), [`L4-CONCEPTION.md:54`](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:54).

- **Le repère choisi avant le premier A peut invalider toute la plage calculée.** Exemple : preuve G54 avec WCO A = −100 ; fichier sélectionnant G55, dont WCO A = 0, puis `G0 A90`. Le calcul avec l’ancienne preuve annonce −10 ; la cible réelle est +90. Exiger le **même repère que celui prouvé**, dès le début, ou une nouvelle preuve spécifique. G90 ne suffit pas.  
  [`L4-CONCEPTION.md:48`](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:48), [`work-offset.js:287`](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/work-offset.js:287).

- **Le sous-ensemble reste ouvert sur les lignes sans A.** Préciser une validation complète : syntaxe entière, nombres finis, doublons/groupes modaux, commandes autorisées ; refuser `%…`, commandes inconnues et M6 déclenchant des séquences non analysées. Exiger **F positif fixé avant le premier G1**, et aucun code exécutable après M2/M30, qui rechargent les décalages. Harmoniser aussi G91 : interdiction globale après A au §2, seulement sur les lignes A au §4.  
  [`program-check.js:369`](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/program-check.js:369), [`program-check.js:399`](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/program-check.js:399), [`GrblController.js:438`](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/controllers/Grbl/GrblController.js:438), [`FIRMWARE.md:90`](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/refonte/FIRMWARE.md:90).

- **Tenue et repérage doivent être liés chronologiquement.** `$1=255` + `holds:true` sont raisonnables ici, mais un zéro réalisé auparavant avec moteur libre ne devient pas fiable ensuite. Exiger le zéro après établissement de la tenue ; invalider lors de sa perte ou d’un changement d’échelle. Une lecture « depuis la bannière » peut également devenir périmée après une écriture console : celle-ci invalide actuellement D2, pas les réglages A. `$1` manque encore à leur liste suivie.  
  [`origin-a.js:56`](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/origin-a.js:56), [`job-service.js:106`](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-service.js:106), [`job-service.js:3091`](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-service.js:3091).

- **L’arrêt sur disparition de A n’existe pas pour les programmes.** La perte efface position/repos, mais conserve le repérage ; `readyFor('resume')` n’a aucune garde A. Concevoir explicitement surveillance, péremption, perte mémorisée `4→3→4`, arrêt et interdiction de reprise. `stillA` actuel exige Idle : il ne convient pas directement à une pause Hold.  
  [`report-proof.js:273`](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/report-proof.js:273), [`job-service.js:479`](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-service.js:479), [`job-service.js:1170`](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-service.js:1170).

**À corriger avant le code**

- **Plage A : formule correcte sous repère/WCO constants**, pour G0/G1 absolus, avec **position machine initiale également contrôlée** et `$133` fini, positif. Un G0 sans A conserve MPos A, même après changement de repère : ne pas recalculer « dernier A + nouveau WCO ». G53 sans A peut rester admissible. Comparer sans arrondi d’affichage ni tolérance extérieure ; définir l’incertitude intérieure : L2 accepte actuellement **0,01°** d’écart, donc les tests à ±0,001° ne suffisent pas.  
  [`axis-a-motion.js:34`](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/axis-a-motion.js:34), [`work-offset.js:462`](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/work-offset.js:462).

- **Y : je recommande deux modes explicites.** Enroulé : positionnement Y puis Y fixe pendant l’usinage enroulé. Indexage : rotation A séparée, puis XYZ à A constant. L’avertissement proposé manque les variations Y sur des lignes séparées ; la présence simultanée des mots Y/A ne prouve pas leur déplacement.  
  [`L4-CONCEPTION.md:35`](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:35).

- **« Vitesse de surface ≤ F » est faux sans conditions.** Sous la métrique firmware supposée : G1, Y centré/fixe, correction d’avance ≤100 %, diamètre réel **D≤360/π = 114,591559… mm**. G0 échappe à F ; Ø100 du mandrin ne borne pas la pièce. Avec Y+A simultanés, les vitesses peuvent s’additionner : à D100, ΔY=1 mm et ΔA=1° peuvent donner **1,324 F**. La métrique du binaire reste à qualifier.  
  [`L4-CONCEPTION.md:20`](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:20), [`job-dashboard.js:220`](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/touch/job-dashboard.js:220).

- **Identité trois axes : intention, pas garantie actuelle.** Conditionner tous les nouveaux effets à A configuré ; conserver L0 sans cette configuration. Les §24/54/82 sont contradictoires sur ce point. Exiger les rejeux commandes, décisions, chronologie et interface prescrits antérieurement. Prévoir aussi explicitement durée nulle et petits fichiers : le repli actuel par lignes commence à **2 000 lignes**.  
  [`AXE-A-CONCEPTION.md:333`](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/AXE-A-CONCEPTION.md:333), [`job-dashboard.js:298`](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/touch/job-dashboard.js:298).

**Remarques**

- **L’affirmation centrale sur L0 est vraie, avec nuance : un programme A peut partir sous les gardes ordinaires.** L0 ne bloque pas le départ ; la reprise à une ligne est bien refusée. Les emplacements proposés avant départ sont adaptés.  
  [`program-check.js:1076`](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/program-check.js:1076), [`resume.js:581`](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/resume.js:581), [`job-service.js:2738`](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-service.js:2738).

- G28.1/G30.1 **mémorisent**, contrairement aux rappels G28/G30 ; leur refus conservateur reste acceptable. T5 prouve une tenue constatée au repos, pas le couple sous coupe. Les faits d’installation ne sont pas vérifiés par cette revue locale.

VERDICT : à revoir