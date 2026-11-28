# Axe A — correction L1, zéro L2 et pas L3, suites de l'avis Astra 11

28 novembre 2026. Travail local dans `cncjs-wt/A`, branche vérifiée `feat/axe-A`, HEAD `e1891fce8ae0fa71c9f57406943b076584464d23`. Les lots L2/L3 sont déjà commités en `41b059c1` ; `e1891fce` contient les corrections de l'avis 10. Cette passe corrige uniquement le DANGER interligne de l'avis 11, sans commit, sans modification de `.git`, sans accès à la carte ni à la tablette. Les commandes des tests sont reçues par des contrôleurs fictifs et le vrai parseur Grbl de CNCjs.

Les avis complets [Astra 9](AXE-A-AVIS-ASTRA-9.md), [Astra 10](AXE-A-AVIS-ASTRA-10.md) et [Astra 11](AXE-A-AVIS-ASTRA-11.md) sont recopiés avec titre et chemins relatifs. L'avis 9 sur `d55c4714` reste « à réaliser » : ses recommandations de cache et d'analyse asynchrone ne font pas partie des corrections demandées ici.

## Faits fournis par l'opérateur

Le moteur A tourne ; un `G91 G1 A-360` fait un tour complet au repère. Échelle qualifiée à `$103=53.333`, pilote en 1/16 ; `touch.axisA.qualified103: 53.333` sera posé par l'opérateur à l'installation. `$133=36000`, `$20=1`, `$21=1`, `$22=1`, `$13=0`, `$113=2000`, `$123=50`, `$1=25`. Le mandrin n'est pas tenu au repos ; aucune déclaration `holds` n'est ajoutée. A n'a pas de capteur. Ces faits sont fournis, pas revérifiés par le développement.

T4 (`$J=` A), T8 (`G10 L20 P1 A0`) et T7 (bornes réellement appliquées par le firmware) restent à faire. La nouvelle instruction de l'opérateur remplace le préalable T7 de la conception : Touch suppose conservativement une course A dans `[-$133, 0]`, sans tirer de conclusion de la prise d'origine XYZ.

## Réalisation

### Avis 11 — erreur carte entre deux lignes

Le palpage bloc refuse désormais `probing.error` dans `waitFor()` et `ensure()`, avec un dernier contrôle avant la création du suivi et l'écriture suivante. Le motif `ETOUCH_PROBE_ERROR` et son numéro carte sont conservés. La garde A continue de laisser les erreurs pendant une ligne au traitement historique de `quiet()` ; aucun arrêt matériel supplémentaire n'est introduit pour ces refus.

Le palpage plaque présentait le même défaut de traitement : `awaitProof()` ignorait l'erreur, puis `write()` laissait la garde A remplacer le motif. Les deux points refusent maintenant l'erreur carte avant les autres contrôles et avant l'écriture.

Le cadrage laser/CNC perdait les erreurs interlignes après le retrait du suivi de la ligne dans `settle()`. Un suivi conservé pendant le cadrage mémorise ces erreurs et est retiré dans `endFrame()`. Le CNC vérifie l'erreur même si l'arrivée a déjà été validée ; `sendNext()` la revérifie avant toute nouvelle écriture. Le laser conserve son traitement de fin de ligne. Les motifs `error:15`/`error:20` restent visibles ; l'invalidation CNC pour `error:15` reste unique, sans invalidation ajoutée pour `error:20`.

Les quatre contre-épreuves demandées pour le bloc, les quatre équivalents plaque et les huit équivalents laser/CNC utilisent le vrai parseur : `error:15` ou `error:20`, A toujours absent ou revenu avant supervision. Deux cas bloc isolent l'attente sans nouveau M5 et l'erreur arrivée après résolution de l'attente, avant sa continuation d'écriture. Quatre témoins de cadrage avec A stable prouvent aussi l'arrêt lorsque la garde A n'intervient pas. Les tests historiques et leurs attentes ne sont pas modifiés.

### L1 — démarrage tardif de l'enregistrement

Le premier correctif reprenait les caches du contrôleur à la création paresseuse ; l'avis 10 a montré qu'ils pouvaient précéder la dernière bannière. `GrblRunner.settingsSinceStartup` mémorise maintenant les réponses dès la construction du runner de cette ouverture de port et est vidé **avant** chaque événement `startup`. Cette table représente directement la génération de démarrage courante : aucun compteur ni écouteur supplémentaire n'est nécessaire. Le cache public historique de CNCjs reste intact. Touch reprend seulement les cinq valeurs utiles à A depuis cette table, après validation numérique ; aucune provenance disponible signifie aucune reprise de cache.

Les événements `settings` mémorisent la valeur validée de **`payload.value`**, y compris `$13`, sans attendre la copie `c.settings` du timer de 250 ms. Une valeur invalide remplace l'ancienne permission par une inconnue. L'unité lue doit aussi concorder avec le `$13` courant du runner : une écriture optimiste de `$13` par le contrôleur n'est pas une preuve de lecture. Cette concordance s'applique à la réception des positions et à leur publication ; des rapports reçus pendant un désaccord d'unité ne peuvent pas réapparaître ensuite. Un reset demandé maintient le verrou jusqu'à sa bannière. Aucun ordre `$$` ajouté.

Le banc C1 reproduit désormais aussi le timer de copie de 250 ms et un redémarrage avant l'enregistrement. « Réglages → bannière → création → rapports A » reste inconnu ; `$13` seul ne requalifie pas les autres réglages. « Bannière → réglages → création » est disponible sans relecture. Les tests du premier correctif L1 sont conservés ; les contre-exemples de l'avis 10 sont ajoutés dans `axis-a-settings-review.test.js`.

### L2 — zéro A indépendant

`origin-a.js` fournit `set-origin-a`, opération distincte des zéros XYZ. Le ticket fixe le repère, MPos A et XYZ et leurs décalages. La preuve D2 garde un complément A (`axisAEvidence`) ; son verdict XYZ reste le même. G92 A doit être lu et exactement nul, sinon `ETOUCH_ORIGIN_A_G92`.

Après la confirmation, une relecture `$#` précède l'écriture ; les gardes sont vérifiées de nouveau dans le même tour d'exécution que celle-ci. La seule écriture d'origine est `G10 L20 P<n> A0`. L'origine machine et les autres axes sont refusés. Après son `ok`, la transaction demande `$#` et exige un rapport Idle avec WCO explicite à quatre valeurs, MPos A inchangée, WPos A à zéro à 0,01 près, repère et XYZ inchangés. Un rapport arrivé immédiatement après l'`ok` compte ; un rapport arrivé avant ne compte pas. Une excursion A, une alarme temporaire ou une perte de preuve ne sont pas effacées par un retour favorable.

Après une écriture non confirmée : « Zéro A non confirmé : le décalage a peut-être été écrit. Vérifiez la position A avant de continuer. » La preuve est invalidée, aucun retour en arrière n'est envoyé. Le repérage angulaire est acquis au succès, perdu à bannière, reset, alarme, retrait de connexion ou recréation du service. Il n'est pas utilisé pour autoriser les programmes : L4 reste hors champ.

`axis-a-sequence.js` capture A une seule fois au début d'un palpage plaque, bloc ou cadrage. Des compteurs indépendants enregistrent toute variation numérique ou perte de A entre deux contrôles ; le retour au même angle ne gomme pas la variation. Les arrêts utilisent les chemins existants : palpage interrompu par `halt`, cadrage annulé par `0x85`. A absent de la configuration n'ajoute aucune garde.

Correction de priorité après revue : la garde A vient après toutes les gardes XYZ existantes du cadrage et du palpage plaque, notamment repos, palpage en cours, preuve broche, référence et décalage D2. Les motifs d'arrêt existants gardent aussi leur priorité si A devient simultanément invalide. En Hold ou pendant un palpage, la raison de cadrage reste respectivement « La machine doit être au repos (Idle) : état Hold. » ou « Palpage en cours. ». La raison A apparaît lorsque les gardes existantes passent.

La même priorité s'applique à la fin d'une ligne de cadrage : arrivée X incorrecte, `error:15` et délai dépassé conservent leur motif, leur résultat et l'invalidation D2 historique, même si A est perdue au même instant. La garde A sert de repli après les contrôles applicables, avant attente, ligne suivante ou succès ; la supervision événementielle réutilise ce même contrôle. Une perte de A seule annule toujours au premier contrôle de 50 ms, sans envoyer de ligne suivante.

**Suite à l'avis 10 :** le repli A du palpage plaque, du palpage bloc et du cadrage laser laisse maintenant la priorité à une erreur carte déjà reçue. Les chemins existants traitent cette erreur et conservent leurs motifs, commandes, invalidations et nettoyages modaux. Le laser consulte le suivi de la ligne conservé dans sa session, même si une publication a déjà soldé le déplacement. Six tests comparent `error:15` et `error:20` avec et sans A : mêmes octets et commandes horodatées, aucune ligne de déplacement suivante.

**Arrêt pendant le zéro A :** l'annulation de la transaction ne termine plus le traitement de la demande. Un rapport `Jog` arrivé avant le contrôle de 50 ms conduit immédiatement à `0x85` ; Run/Hold suivent `halt`, Home/Door gardent leur reset historique. Le retour sans commande est réservé à Idle, workflow au repos, sans déplacement ni homing suivi, sans commande en tampon ni arrêt de broche requis par `haltPlan`. Des commandes sender non acquittées ou un feeder en attente suivent aussi hold puis reset. La réponse `$#` tardive ne déclenche jamais le `G10` annulé.

### L3 — pas angulaires

`axis-a-motion.js` reste séparé de la liste XYZ `AXES`. Pas acceptés : 0,1 / 1 / 5 / 15 / 45 / 90°. A doit être disponible et immobile sur deux rapports ; `$13=0`, `$103` qualifié à ±0,001, `$113` positif, `$133` positif et `$20=1` doivent être connus. Après une bannière, les réglages antérieurs conservés par CNCjs ne satisfont plus ces gardes : chaque valeur doit être relue. À la création tardive, seules les réponses de la dernière génération de démarrage sont reprises, comme pour L1.

Chaque pas exige la preuve broche C1 complète, même à 0,1° : FS explicite nul et M5 récent. La propriété « La main » et les contrôles communs restent ceux des déplacements existants. La cible machine doit rester dans `[-$133, 0]`. Vitesse par défaut `min(720, $113)` en °/min, arrondie vers le bas au millième pour respecter le plafond. Une vitesse explicitement excessive est refusée. Ligne : `$J=G91 G21 A<pas signé> F<vitesse>`. Perte de A pendant le pas : annulation par le chemin existant `0x85`, y compris pour une perte 4→3→4 entre deux contrôles ou pendant l'appel d'écriture. Le continu A est refusé avec une raison « prévu plus tard ».

### Page et simulateur

Écran 3 : A pièce sous Z, « Zéro A ici » et sa raison serveur, deux boutons A−/A+ et un choix de pas. Les contrôles restent cachés sans configuration A. « Zéro XYZ ici » conserve X, Y, Z. Un refus par la course est maintenant **visible**, préfixé par A+ ou A−, notamment à MPos A=0 et A=−$133 ; le zéro pièce ne déplace pas ces bornes machine. Texte permanent FR : « Touch contrôle seulement les courses X, Y, Z ; le volume balayé par la pièce, le mandrin et le bridage n’est pas vérifié. » Même périmètre en EN/ES. Les tests vérifient les deux bornes dans les trois langues, avec la conservation des refus globaux.

Le simulateur conserve trois axes par défaut. Option `axisA:true` : quatrième valeur, décalages A dans `$#`, `G10 L20` A, `$J=` A et course bornée. Une variante `axisAOriginApplies:false` reproduit un décalage enregistré mais non appliqué. Cela ne qualifie pas le firmware réel.

## Écarts explicités

- L3 est réalisé avant T7 selon la nouvelle politique demandée ; aucun continu, aucun programme L4, B/C, G92, ni écriture des réglages carte.
- `$20` lisible mais différent de 1 est également refusé : l'hypothèse de limites logicielles actives n'est alors plus remplie.
- Un pas estimé à plus de 60 secondes est refusé ; c'est la durée maximale du chemin de déplacement existant, utile quand `$113` est très faible.
- La garde des séquences abandonne aussi une variation numérique de A inférieure à 0,01° : un axe censé ne pas tourner doit garder exactement son nombre rapporté. Les comparaisons de zéro utilisent bien la tolérance de 0,01° du contrat.
- Autorisation ciblée reçue : `axis-a-reset.test.js` et `axis-a-l1.test.js` retirent uniquement les dix chemins explicitement nommés dans `AXIS_A_ADDED_SNAPSHOT_PATHS` : `axisA`, `motion.angularReferenceA`, `motion.canJogA`, `motion.jogAReason`, `motion.jogAFeed`, `motion.jogALimits`, `motion.canSetOriginA`, `motion.setOriginAReason`, `motion.refusals.jogA`, `motion.refusals.setOriginA`. Le nouveau conteneur `motion.refusals` n'est retiré que s'il reste vide. Aucun préfixe ni motif générique, aucune raison XYZ supprimée ; égalité stricte de tout le reste, écritures et chronologie comprises.
- Le rejeu complet avec A actif utilise A confirmé (zéro ou angle non nul), condition nécessaire au cadrage L2. Les cas A inconnu et A tournant vérifient séparément les différences attendues de refus de séquence, l'identité de tous les autres champs et l'absence d'écriture ou délai. B remplace A pour le refus commun d'un axe non pris en charge ; le refus historique de A sans réglage reste couvert dans les suites L3 et de séquences. La chronologie des commandes est désormais aussi comparée dans le rejeu L1. L'identité **sans réglage A**, y compris avec A variable, reste intégrale.
- La version unique de cache passe de `v2v` à `v2w`. Avec l'autorisation reçue, les neuf anciens bancs sont alignés par exactement **20 remplacements littéraux** dans les attentes, faux workers et texte de résultat associé, sans autre changement de leur contenu. Le vérificateur confirme la cohérence des ressources de production en `v2w`.

## Fichiers de cette passe

- Serveur (3) : `src/server/services/touch/{block-probe,plate-probe,motion}.js`.
- Bancs serveur (3) : nouveaux `axis-a-block-interline.test.js`, `axis-a-plate-interline.test.js`, `axis-a-frame-between-lines.test.js` sous `src/server/services/touch/__tests__/`.
- Documentation (2) : avis 11 et ce rapport. **8 fichiers non commités** ; aucune modification de page, de réglage, de service commun ou de parseur.

## Fichiers de la passe avis 10 (historique)

- Serveur (5) : `src/server/controllers/Grbl/GrblRunner.js`, `src/server/services/touch/{job-service,plate-probe,block-probe,motion}.js`.
- Bancs serveur (4) : nouveaux `axis-a-settings-review.test.js`, `axis-a-board-errors.test.js` ; ajouts dans `axis-a-origin.test.js` et `support/c1-bench.js`.
- Page et bancs (4) : `touch/real-motion.js`, `touch/i18n-messages-origin.js`, `test-axis-a-l3.cjs`, `test-axis-a-l2-l3-browser.cjs` sous `examples/cncjs-touch/`.
- Documentation (3) : les avis 9/10 et ce rapport. Ces 16 fichiers ont été intégrés à `e1891fce` avant la présente passe.

## Fichiers des lots L2/L3 initiaux

- Serveur : `job-service.js`, `report-proof.js`, `motion.js`, `work-offset.js`, `plate-probe.js`, `block-probe.js` ; nouveaux `origin-a.js`, `axis-a-motion.js`, `axis-a-sequence.js`.
- Banc serveur : `__tests__/support/c1-bench.js` (option de création tardive) ; nouveaux `axis-a-late-record.test.js`, `axis-a-origin.test.js`, `axis-a-l3.test.js`, `axis-a-sequences.test.js`, `axis-a-sequence-review.test.js` ; adaptation ciblée autorisée de `axis-a-reset.test.js` et `axis-a-l1.test.js`.
- Simulateur : `grbl-simulator/grbl-simulator.js`, nouveau `grbl-simulator/__tests__/axis-a.test.js`.
- Page, sous `examples/cncjs-touch/touch/` : `real-motion.js`, `job-controls.js`, `responsive.css`, `i18n-messages-origin.js`, `i18n-messages-machine.js`, `i18n-messages-refus.js`.
- Cache seulement : `index.html`, `simulation.html`, `tablet-profile.js`, `laser-view.js`, `library-preview-worker.js`, `library-preview.js`, `preview-3d-worker.js`, `preview-3d.js`, `preview-inspect.js`.
- Bancs page : nouveaux `test-axis-a-l2.cjs`, `test-axis-a-l3.cjs`, `test-axis-a-l2-l3-browser.cjs` ; inscription des deux bancs hors navigateur dans `verify-project.cjs`.
- Attentes de cache uniquement : `test-preview-worker.cjs`, `test-preview-3d.cjs`, `test-connect-cnc.cjs`, `test-v2-gate.cjs`, `test-v2-i18n.cjs`, `test-v2-observation-lifecycle.cjs`, `test-more-screen.cjs`, `test-transverse-screen.cjs`, `test-program-analysis.cjs`.
- Documentation : ce rapport et `design/refonte/PROTOCOLE-ESSAI.md`.

## Vérifications de l'avis 11

**22 nouvelles contre-épreuves : 22 échecs sur le code `e1891fce`, puis 22 réussites après correction.** Les quatre cas bloc demandés reproduisent chacun l'écriture indue `G53 G1 Z-23 F500` avant l'arrêt.

| Contre-épreuves | `e1891fce` | Corrigé |
|---|---|---|
| Bloc : 2 erreurs × A absent/revenu | **4/4 échecs**, un retrait Z supplémentaire par cas | **4/4 réussites**, motif carte, aucun retrait |
| Bloc : sans nouveau M5 ; erreur après résolution de l'attente | **2/2 échecs**, attente laissée ouverte ou retrait envoyé | **2/2 réussites**, refus dans l'attente ou avant sa continuation d'écriture |
| Plaque : 2 erreurs × A absent/revenu | **4/4 échecs de motif**, aucun retrait grâce à la garde A persistante | **4/4 réussites**, motif carte conservé |
| Cadrage laser/CNC : 2 erreurs × A absent/revenu | **8/8 échecs de motif**, aucun mouvement suivant grâce à A | **8/8 réussites**, motif carte conservé |
| Cadrage laser/CNC : 2 erreurs, A stable | **4/4 échecs**, une ligne `$J` supplémentaire par cas | **4/4 réussites**, aucune ligne suivante |

Comparaison avec **`41b059c1`** : chaque module concerné a été chargé depuis `git show` par un transformateur Jest temporaire, en mémoire, sans remplacement des sources de travail ni changement de branche. Les assertions de motif ont été distinguées des assertions d'écriture pour cette référence historique, dont la garde A remplaçait déjà le motif carte. Bloc : **6/6 écritures identiques** ; plaque : **4/4 écritures identiques** (nettoyage modal `G0` sans coordonnée seulement après l'erreur). Cadrage avec A absent/revenu : **8/8 sans mouvement supplémentaire** pour les deux versions. A stable : `41b059c1` envoyait encore **1 mouvement dans chacun des 4 cas**, contre **0 après correction**. Ainsi **aucune écriture de mouvement de plus que `41b059c1` dans les 22 scénarios**.

| Commande / portée | Résultat observé |
|---|---|
| `npx.cmd jest src/server/services/touch src/server/services/cncengine src/server/api grbl-simulator --coverage=false` | **81/81 suites, 2277/2277 tests réussis, 0 échec, 0 instantané Jest**, sortie 0 ; **93,168 s**. |
| `node examples/cncjs-touch/verify-project.cjs` | **238/238 contrôles réussis**, sortie 0. |
| `npx.cmd eslint` sur les **6 fichiers JavaScript** de cette passe | **0 erreur, 0 avertissement**, sortie 0. |
| `git diff --check` en lecture seule ; intégrité de la copie d'avis | **0 erreur** ; corps de l'avis 11 identique à la source après conversion des liens. HEAD inchangé. |

Les six tests de l'avis 10 sur les erreurs pendant une ligne passent toujours, sans adaptation de leurs attentes. Les nouveaux tests cadrage vérifient aussi le retrait de l'écouteur d'erreur à la fin et l'invalidation CNC exactement une fois pour `error:15`, jamais pour `error:20`. Relecture indépendante des trois correctifs : aucun défaut bloquant trouvé.

Traces locales : `output/axis-a-astra11-jest.log`, `output/axis-a-astra11-verify.log`, `output/axis-a-astra11-eslint.log`, `output/axis-a-astra11-block-e1891fce.log` et `output/axis-a-astra11-block-41b059c1.log`. L'avertissement expérimental Node `localStorage` est sans échec de test. Aucun processus tiers n'a été arrêté ; aucun essai matériel ni navigateur n'a été lancé dans cette passe. T4/T8 et le rendu tactile restent non validés.

## Vérifications de l'avis 10 (historique)

Les quatre points serveur ont chacun leur reproduction rouge avant changement de production. Les attentes des tests historiques ne sont pas modifiées.

| Défaut | Avant correction | Après correction |
|---|---|---|
| 1 — valeurs reçues avant copie à 250 ms | **12/12 échecs** : `$103`, `$113`, `$133`, `$20`, `$13`, plafond par défaut et valeurs invalides | **13/13 réussis**, avec un cas supplémentaire sur l'écriture optimiste de `$13` |
| 2 — provenance lors de la création tardive | **1 échec / 2 tests** : les caches antérieurs à la dernière bannière libéraient A | **2/2 réussis** ; les deux ordres d'événements restent distingués |
| 3 — Arrêter pendant le zéro A | **5 échecs / 6 nouveaux tests** : Jog, Run, Hold, Home et Door ; Idle déjà correct | **8/8 réussis**, avec sender/feeder en attente ; suite zéro A complète **62/62** |
| 4 — erreur carte puis perte A | **6/6 échecs** : plaque, bloc et laser × `error:15` / `error:20` | **6/6 réussis**, raisons et effets historiques comparés sans A |
| Page — motif visible et texte de périmètre | Deux exécutions rouges distinctes : motif caché, puis ancien texte | **18 nouveaux contrôles réussis**, inclus dans les **153** du banc L3 |

Le premier journal serveur rouge totalise **18 échecs, 56 réussites, 74 tests**. Le point 4 a été reproduit séparément. Cette passe ajoute au total **29 tests Jest** : 15 réglages/provenance, 8 arrêt, 6 erreurs carte.

| Commande / portée | Résultat observé |
|---|---|
| `npx.cmd jest src/server/services/touch src/server/services/cncengine src/server/api grbl-simulator --coverage=false` | **78/78 suites, 2255/2255 tests réussis, 0 échec, 0 instantané Jest**, sortie 0 ; **91,754 s**. |
| `node examples/cncjs-touch/verify-project.cjs` | **238/238 contrôles réussis**, sortie 0. |
| `node examples/cncjs-touch/test-axis-a-l2.cjs` | **81/81 contrôles réussis**, sortie 0. |
| `node examples/cncjs-touch/test-axis-a-l3.cjs` | **153/153 contrôles réussis**, sortie 0. |
| `node examples/cncjs-touch/test-axis-a-l2-l3-browser.cjs` | **SKIP, 0 contrôle**, sortie 0 : `timeout Page.enable` avant navigation. Aucune nouvelle validation du rendu. |
| `npx.cmd eslint` sur les **9 fichiers src/server** de cette passe | **0 erreur, 0 avertissement**, sortie 0. |
| `git diff --check` en lecture seule ; intégrité des copies d'avis | **0 erreur** ; corps des deux avis identiques aux sources après remplacement des liens absolus. HEAD inchangé. |

Le banc navigateur de `843b8052` avait été annoncé réussi à **315 contrôles** par l'opérateur. Cela ne vaut pas résultat de cette passe : ses deux essais locaux ont échoué avant navigation. Le banc étendu vise 15 états (3 langues × absent, inconnu, disponible, borne haute, borne basse) et vérifiera aussi visibilité, texte, rectangles et accès tactile des refus lorsqu'un navigateur pourra être piloté.

Traces locales : `output/axis-a-astra10-settings-stop-before.log`, `output/axis-a-astra10-settings-stop-after.log`, `output/axis-a-astra10-stop-final.log`, `output/axis-a-astra10-jest.log`, `output/axis-a-astra10-verify.log`, `output/axis-a-astra10-l2.log`, `output/axis-a-astra10-l3.log`, `output/axis-a-astra10-browser.log`, `output/axis-a-astra10-eslint.log` et `output/axis-a-l2-l3-browser/measurements.json`. L'avertissement expérimental Node `localStorage` est sans échec de test. Aucun processus tiers n'a été arrêté.

## Vérifications historiques des lots L2/L3 (avant l'avis 10)

| Commande / portée | Résultat observé |
|---|---|
| `npx.cmd jest src/server/services/touch src/server/services/cncengine src/server/api grbl-simulator --coverage=false` | **76/76 suites réussies ; 2226/2226 tests réussis ; 0 échec ; 0 instantané Jest ; sortie 0 ; 92,278 s.** |
| Six nouvelles suites Jest | **171 tests réussis**, tous inclus dans la commande ci-dessus : création tardive 1, zéro A 54, jog A 74, séquences 9, revue séquences 24, simulateur A 9. |
| Deux suites adaptées `axis-a-reset.test.js` et `axis-a-l1.test.js` | **58/58 tests réussis**, sortie 0 ; également inclus dans la passe complète. |
| `node examples/cncjs-touch/verify-project.cjs` | **238/238 contrôles réussis**, sortie 0. |
| `node examples/cncjs-touch/test-axis-a-l2.cjs` | **81 contrôles réussis**, FR/EN/ES, trois états A, ticket, degrés, XYZ conservés ; sortie 0. |
| `node examples/cncjs-touch/test-axis-a-l3.cjs` | **135 contrôles réussis**, dont 39 de cascade CSS/DOM ; sortie 0. |
| `npx.cmd eslint` sur les 17 fichiers `src/server` modifiés/ajoutés listés plus haut | **0 erreur, 0 avertissement**, sortie 0. |
| `node examples/cncjs-touch/test-axis-a-l2-l3-browser.cjs` (facultatif, passe précédente, non relancé) | Deux premières tentatives échouées sur **`timeout Page.enable` avant navigation** ; la dernière passe du banc a produit **`SKIP`, 0 contrôle**, sortie 0. Aucune capture ni mesure réelle. `output/axis-a-l2-l3-browser/measurements.json` conserve la raison. Ce n'est pas une validation du rendu. |

**Neuf échecs Jest résolus** : correction de priorité des gardes avant adaptation des attentes autorisées. Les huit cas de reset conservent les mêmes écritures et instants de commande, avec comparaison stricte de l'instantané après retrait de la liste fermée A. Le rejeu L1 conserve la comparaison de tout le reste ; les cas A non confirmé vérifient explicitement les nouveaux refus, sans les effacer. Quinze nouveaux cas dans la revue de séquences et deux dans L1 portent le total de 2209 à 2226 tests. Les tests de priorité ont été observés rouges avant correction : **6 échecs / 16 tests**, puis **3 échecs / 22 tests** pour les motifs de fin de ligne de cadrage et leurs effets D2. Les deux suites de séquences passent finalement **33/33 tests** ; les deux derniers cas prouvent l'annulation A seule à l'instant 10050 du banc, ligne en attente ou XYZ prêts.

**Neuf échecs page résolus** : les neuf bancs de cache cités plus haut passent, y compris les deux faux workers sous leur URL `v2w`. Le contrôle dédié `test-cache-version.cjs` passe aussi. Le vérificateur utilise uniquement des doubles hors ligne ; son rapport indique `physicalMachineTested: false`.

Les rejeux sans réglage ou avec `enabled:false` comparent les trois valeurs, quatre valeurs à zéro et quatre valeurs avec A variable : mêmes octets, refus, instantanés et horodatages dans les séquences XYZ, plaque et cadrage. Les suites historiques des opérations XYZ et D2 passent sans retouche. Les adaptations d'attentes sont limitées aux deux suites A et aux neuf bancs de version autorisés ; aucune raison XYZ n'est retirée des comparaisons.

Traces de cette passe : `output/axis-a-jest-followup.log`, `output/axis-a-verify-project-followup.log` et `output/axis-a-verify-project-followup.json` (option `--report`). Node émet un avertissement expérimental `localStorage` pendant Jest ; aucune erreur de test ni de lint.

**Rouges observés avant correction** : L1 tardif 1/1 ; première série zéro A 18/18, puis SSE 2/50 et bornes de tolérance 2/54 ; première série pas A 64/68, cache des réglages après bannière 1/72, réponses synchrones et qualification 7/73 ; premières séquences 8/9, activation A en cours de séquence 3/9 ; simulateur 8/9 ; chaque nouveau banc de page échouait d'abord sur l'absence du contrôle demandé. Les suites nouvelles sont toutes vertes dans la passe finale.

## Non vérifié et essais réels

Les calculs, le vrai parseur, le service, le simulateur et les bancs de page ne prouvent ni l'arrêt physique de la broche, ni les angles ou collisions réels, ni l'arrivée de `0x85` si la liaison tombe. La tenue mécanique reste absente. Aucun essai ni déploiement matériel n'a été fait.

Le budget théorique de la colonne A reste **646,8 / 663 px** dans le banc CSS à 1366×911, avec trois lignes de 16 px supposées pour l'avertissement et la raison. Les deux boutons A de 48 px occupent l'espace entre les boutons Z ; les six flèches XYZ de 96 px sont conservées. **Ce calcul ne mesure pas les glyphes ni les rectangles d'un navigateur** : le nouveau texte et les motifs de borne visibles restent à mesurer, ainsi que l'absence réelle de défilement et l'usage tactile. Le banc navigateur étendu couvre ces cas, mais n'a pas dépassé `Page.enable` dans cette passe. Ses tentatives utilisent une fixture locale sur `127.0.0.1`, sans accès aux adresses machine.

Suivre la section axe A L2/L3 de `../refonte/PROTOCOLE-ESSAI.md` : T4 pour l'acceptation des pas `$J=` A, T8 pour le zéro A et ses preuves, puis les gestes de la tablette à 1366×911. Relever les réponses brutes et les quatre valeurs avant/après. En cas de refus ou de zéro non confirmé, arrêter l'essai et conserver les relevés ; ne pas contourner le refus.
