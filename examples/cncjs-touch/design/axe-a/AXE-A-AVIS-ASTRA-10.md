# Axe A : avis d'Astra n° 10, relecture des lots L2/L3

Reçu le 28 novembre 2026. Porte sur `d55c4714..41b059c1`. Texte recopié intégralement ; liens absolus remplacés par des chemins relatifs à ce document.

Relecture de `d55c4714..41b059c1`, en lecture seule. **L’installation doit attendre les corrections ci-dessous.** Aucun fichier modifié, aucun contact machine.

**Danger (bloque l’installation)**

1. **Une nouvelle valeur de réglage peut laisser les anciennes gardes A actives.**  
   [job-service.js:659](../../../../src/server/services/touch/job-service.js:659) reçoit l’événement du parseur, mais mémorise `allSettings(c)` au lieu de `payload.value`. Or `c.settings` n’est actualisé que par le timer de 250 ms de [GrblController.js:967](../../../../src/server/controllers/Grbl/GrblController.js:967).

   **Reproduction confirmée**, avec cette copie différée reproduite en mémoire : après réception de `$103=800`, le suivi conserve `scale:"qualified"` et autorise **`$J=G91 G21 A-1 F720`**. La qualification reste attachée à l’ancien `53.333`. Même défaut reproduit avec `$113=100` — émission de `F720` — et `$133=100` — pas accepté depuis MPos A=−180. L’actualisation ultérieure de `c.settings` ne répare pas le suivi.

   **Correction :** enregistrer la valeur validée de `payload.value`. Pour `$13`, déterminer également l’unité depuis cette réponse. Ajouter un banc reproduisant le décalage réel entre `runner.settings` et `c.settings`.

2. **La correction L1 ne garantit pas la provenance des réglages à la création tardive.**  
   [job-service.js:410](../../../../src/server/services/touch/job-service.js:410) reprend aveuglément l’unité et les réglages conservés. Une ouverture de port peut pourtant contenir plusieurs redémarrages ; `GrblRunner` conserve ses réglages à la bannière.

   **Reproduction confirmée :** lecture des réglages → nouvelle bannière → création de l’enregistrement → rapports A, **sans nouvelle lecture des réglages**. A devient `available`, l’échelle `qualified`, et le pas est accepté. Le verrou fonctionne lorsque l’enregistrement existait avant la bannière, mais pas dans cette séquence.

   **Correction :** associer les réglages à une génération de démarrage suivie dès le contrôleur, puis reprendre uniquement ceux lus après sa dernière bannière. Sans cette provenance, conserver A inconnu jusqu’à une lecture nouvelle. Le test tardif actuel couvre seulement « bannière → réglages → enregistrement ».

**À corriger avant l’installation**

3. **Un premier appui sur Arrêter peut être absorbé pendant le zéro A.**  
   [job-service.js:2443](../../../../src/server/services/touch/job-service.js:2443) retourne après l’annulation de la transaction, avant le traitement normal d’arrêt.

   **Reproduction :** zéro A en attente de `$#`, arrivée d’un rapport `Jog` correspondant à un mouvement extérieur à Touch, puis `stop` avant le prochain contrôle de 50 ms. Réponse « Vérification du zéro A interrompue… », **aucun `0x85` envoyé**. Après le contrôle, un deuxième appui envoie bien `0x85`.

   **Correction :** annuler la transaction puis poursuivre le chemin normal d’arrêt selon l’état courant. Ne retourner sans commande que si la machine est effectivement au repos.

4. **La priorité des erreurs existantes reste incorrecte pour les palpages et le cadrage laser.**  
   Références : [plate-probe.js:396](../../../../src/server/services/touch/plate-probe.js:396), [block-probe.js:709](../../../../src/server/services/touch/block-probe.js:709), [motion.js:1033](../../../../src/server/services/touch/motion.js:1033).

   **Reproductions :** pendant une ligne, réception de `error:15`, puis disparition de A avant supervision. Le refus carte est remplacé par `ETOUCH_PLATE_POSITION`, `ETOUCH_PROBE_POSITION`, ou `cancelled/axisA` pour le laser. La correction du cadrage CNC ne couvre donc pas ces trois chemins.

   **Correction :** traiter les erreurs carte déjà reçues avant le repli A, en conservant leurs motifs et effets historiques. Aucune ligne de mouvement suivante n’est partie dans ces reproductions.

**Remarques**

- Hors défauts ci-dessus, les chemins examinés sont cohérents : `G10 L20 P1…P6 A0` seul, relectures `$#`, G92 A nul, preuve WCO après `ok`, protection des XYZ ; pas A bornés, preuve broche complète, repos, propriété « La main » et annulation sur perte transitoire de A.
- **Au démarrage, MPos A=0 interdit correctement A+.** Le zéro pièce ne change pas cette borne machine. Toutefois, [real-motion.js:447](../../../../examples/cncjs-touch/touch/real-motion.js:447) explique ce refus uniquement dans le `title` du bouton désactivé : afficher une raison visible sur tablette.
- [real-motion.js:439](../../../../examples/cncjs-touch/touch/real-motion.js:439) affirme « Courses X, Y, Z vérifiées » même sans référence XYZ acquise. Préférer une formulation décrivant le périmètre du contrôle.
- **227 tests serveur existants réussis**, avec caches neutralisés en mémoire ; bancs page L2 **81/81**, L3 **135/135**, et banc historique des déplacements réussi. Les contre-exemples ci-dessus ont été reproduits séparément en mémoire. Identité sans réglage A conservée dans les rejeux exécutés. FR/EN/ES contrôlés ; aucun rendu tactile réel validé dans cette relecture.

**VERDICT : à revoir**

