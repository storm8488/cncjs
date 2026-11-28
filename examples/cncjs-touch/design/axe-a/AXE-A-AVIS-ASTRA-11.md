# Axe A : avis d'Astra n° 11, relecture des lots L2/L3

Reçu le 28 novembre 2026. Porte sur `41b059c1..e1891fce`. Texte recopié intégralement ; liens absolus remplacés par des chemins relatifs à ce document.

Relecture de `41b059c1..e1891fce`, en lecture seule. **L’installation doit encore attendre : une régression de sécurité est reproduite.** Aucun fichier du dépôt modifié, aucun contact machine.

**Danger (bloque l’installation)**

1. **Une erreur reçue entre deux lignes de palpage bloc masque la perte de A et laisse partir un mouvement Z.**

   Dans [block-probe.js:709](../../../../src/server/services/touch/block-probe.js:709), `!probing.error` désactive la garde A. Or [ensure():734](../../../../src/server/services/touch/block-probe.js:734) ne refuse pas cette erreur mémorisée avant l’[écriture suivante:863](../../../../src/server/services/touch/block-probe.js:863).

   **Reproduction confirmée avec le vrai parseur :**

   - Palpage bloc Z, A=-30 ; première ligne `G38.3 Z-18 F100`.
   - Contact `[PRB:-100,-100,-25:1]`, puis `ok` et rapports Idle. Le retrait attend encore une nouvelle preuve M5.
   - Réception de `error:15`, disparition de A, puis rapport modal M5 acquitté.
   - **HEAD écrit `G53 G1 Z-23 F500`, puis seulement `!` et `0x18`.**

   Le même rejeu avec `block-probe.js` de `41b059c1` n’écrit **aucun mouvement supplémentaire**, seulement `G0` de nettoyage modal.

   Également reproduit avec `error:20`, et lorsque A revient avant la supervision : **quatre cas défaillants**. Il s’agit d’un flux interligne injecté en mémoire ; l’origine matérielle de cette erreur interligne n’est pas démontrée.

   **Correction proposée :** traiter l’erreur mémorisée dans les attentes interlignes et immédiatement avant toute nouvelle écriture, en conservant le motif carte. Ne pas attendre le `quiet()` de la ligne suivante pour découvrir l’erreur.

**À corriger avant l’installation**

Aucun autre défaut confirmé. Ajouter les quatre contre-épreuves ci-dessus : aucune nouvelle ligne de mouvement ne doit partir, avec A toujours absent ou revenu. Les tests actuels couvrent l’erreur pendant une ligne, mais manquent cette attente entre lignes.

**Remarques**

- **Avis 10, point 1 fermé.** [job-service.js:684](../../../../src/server/services/touch/job-service.js:684) utilise désormais `payload.value`. Changements `$103`, `$113`, `$133`, `$20` et `$13` rejoués avant la copie différée : refus immédiats corrects ; `$113=100` plafonne effectivement la ligne à `F100`.

- **Point 2 et correction L1 fermés sur les reproductions.** [GrblRunner.js:197](../../../../src/server/controllers/Grbl/GrblRunner.js:197) mémorise les réponses et vide leur provenance avant chaque bannière. [job-service.js:432](../../../../src/server/services/touch/job-service.js:432) reprend uniquement cette provenance. « Réglages → bannière → création » reste inconnu ; « bannière → réglages → création » fonctionne. Les rapports reçus pendant un désaccord d’unité ne sont pas réutilisés ensuite.

- **Point 3 fermé.** [job-service.js:2464](../../../../src/server/services/touch/job-service.js:2464) poursuit l’arrêt après annulation du zéro. Jog reçoit `0x85` ; les autres états et les files en attente suivent leurs chemins d’arrêt. Une réponse `$#` tardive ne déclenche aucun `G10`.

- **Point 4 : reproductions initiales fermées, correction globalement non validée** à cause du danger ci-dessus. Les erreurs pendant une ligne conservent leur motif pour plaque, bloc et laser.

- **Autres gardes examinées :** aucun autre défaut reproduit sur `G10 L20 P<n> A0`, les relectures `$#`, l’échelle, `$113`, les bornes `[-$133,0]`, le repos, la broche, « La main » et l’annulation des pas sur perte de A. Les rejeux sans réglage A et les priorités XYZ passent.

- **Page :** les deux remarques sont corrigées dans [real-motion.js:439](../../touch/real-motion.js:439) : périmètre XYZ correctement formulé et raison A+/A− visible en FR/EN/ES. À MPos A=0, A+ reste bloqué indépendamment du zéro pièce.

**Vérifications : 23 suites serveur, 896 tests réussis ; page L2 81/81, L3 153/153, banc historique des déplacements réussi.** Le nouveau rendu tactile et les essais matériels T4/T8 restent non validés.

**VERDICT : à revoir**

