Revue de `d7e13951`, en lecture seule, sans modification, réseau ni action machine. **La révision 2 laisse des blocages de conception.**

**Danger (bloque)**

- **Le contrôle sur le texte brut peut être contourné.** Avec le vrai parseur : `G2(note)8` devient `G28`, `B(note)90` devient `B90`, `(note)$H` devient `$H`. Sans A, la liste blanche ne les rattrape pas. Prévoir deux passes : texte brut pour expressions/directives, puis texte effectivement envoyé pour commandes interdites, B/C et `$`. **D1 reste partiellement ouvert.**  
  [L4-CONCEPTION.md:56](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:56), [GrblController.js:408](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/controllers/Grbl/GrblController.js:408).

- **Les modes hérités des lignes XYZ restent ouverts.** `Z-5` avant tout mode de déplacement fixé peut hériter de G38.x ; le contrôle produit seulement `unknown`. Autre contre-épreuve : après positionnement et F100, `G2 X10 R10` sans plan fixé est déclaré `validated`, avec Z constant, alors qu’un G18 hérité fait varier Z. Exiger le mode avant **tout mouvement**, et le plan avant tout arc ; définir le traitement des G18/G19 actuellement non interprétés. **D3 n’est pas fermé.** Le cas G91 hérité avant le premier XYZ est, lui, couvert par les gardes ordinaires.  
  [L4-CONCEPTION.md:44](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:44), [program-check.js:299](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/program-check.js:299), [program-check.js:608](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/program-check.js:608).

- **La surveillance et la reprise restent insuffisantes.** Le silence rend A inconnu sans incrémenter `axisALoss` ; un rapport ultérieur rétablit sa disponibilité. De même, `available` ne garantit ni qualification ni repérage valide. Il faut une surveillance temporisée et une perte mémorisée pour péremption, perte de tenue/qualification/repérage, avec arrêt et reprise interdite. Cette surveillance doit rester attachée au programme même si `enabled` devient faux. **D5 reste ouvert ; D4 est traité au départ seulement.**  
  [L4-CONCEPTION.md:100](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:100), [report-proof.js:309](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/report-proof.js:309), [job-service.js:300](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-service.js:300).

**À corriger avant le code**

- **Y : je maintiens deux contrats explicites.** Enroulé : positionnement Y puis Y fixe. Indexage : rotation séparée, puis XYZ à A constant. Interdire Y+A sur une ligne autorise encore l’alternance XZA / Y / XZA : **C2 n’est pas fermé**.  
  [L4-CONCEPTION.md:48](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:48).

- **Plage A : formule correcte**, avec G90, WCO constant et position initiale incluse. Un G0 sans A conserve MPos A ; les changements de repère sont désormais refusés. Comparer sans arrondi d’affichage est juste. Cependant, L2 accepte effectivement `0,0100004°` d’écart par son arrondi au millionième : harmoniser cette tolérance avec la marge de `0,01°`. **C1 est presque fermé.**  
  [L4-CONCEPTION.md:74](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:74), [work-offset.js:466](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/work-offset.js:466).

- **Grammaire et essais :** « un mot par lettre » interdit le propre T9 `G21 G90 G94 G1…`. Écrire unicité des paramètres, et des G/M **par groupe modal** ; accepter F dans le premier bloc d’avance et contrôler ses valeurs suivantes. T9 doit préciser une position machine initiale permettant A90 : zéro pièce à MPos=0 conduirait hors course. Les 15 s sont nominales.  
  [L4-CONCEPTION.md:42](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:42), [L4-CONCEPTION.md:119](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:119).

- **« Arrêté » est prématuré** tant que l’immobilisation n’est pas confirmée : annoncer « arrêt demandé ».  
  [L4-CONCEPTION.md:101](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:101), [halt.js:65](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/halt.js:65).

**Remarques**

- **L’affirmation sur L0 est vraie** : un programme A peut partir sous les gardes ordinaires ; l’avertissement ne bloque pas. La reprise à une ligne est refusée.  
  [program-check.js:1076](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/program-check.js:1076), [resume.js:581](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/resume.js:581).

- **Tenue : exigence raisonnable ici.** `$1=255` lu avec provenance, `holds` après T5 et zéro postérieur constituent un préalable cohérent. T5 constate la tenue au repos, pas le couple sous coupe. Une relecture inchangée de `$$` ne devrait pas imposer un nouveau zéro.  
  [L4-CONCEPTION.md:83](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:83).

- **Avance : C3 est fermé**, puisque la promesse est retirée. L’ancienne borne exigeait notamment G1, correction ≤100 %, Y centré/fixe et métrique firmware qualifiée ; le seuil exact serait `360/π ≈ 114,591559 mm`, pas 114,6.  
  [L4-CONCEPTION.md:33](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:33).

- **Trois axes : C4 est correctement prescrit, pas encore démontré.** Le conditionnement intégral et les rejeux demandés conviennent. **D2 est également fermé dans la conception.** Les nouveaux défauts principaux sont la détection exclusivement brute et l’ambiguïté grammaticale.  
  [L4-CONCEPTION.md:69](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:69), [L4-CONCEPTION.md:109](/C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-CONCEPTION.md:109).

VERDICT : à revoir

