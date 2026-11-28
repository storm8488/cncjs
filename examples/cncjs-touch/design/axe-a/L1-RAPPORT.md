# Axe A, lot L1 « voir la position A » : rapport

27 novembre 2026. Arbre `cncjs-wt/A`, branche `feat/axe-A`. Conception : `AXE-A-CONCEPTION.md` révision 3, § 3 « Règle commune » et « L1 » ; lecture de la carte : `LECTURE-CARTE-2026-11-27.md`. **Rien n'a été installé sur une tablette, rien n'a été envoyé à une carte, rien n'est poussé.**

## Ce qui est fait

La position de l'axe A est **affichée**, et rien d'autre : aucune commande nouvelle vers la carte, aucun bouton, aucune garde modifiée.

### Trois états

| État | Condition | Ce que la page reçoit et montre |
|---|---|---|
| **Absent** | `touch.axisA.enabled` n'est pas exactement `true` dans `.cncrc` | Rien : la clé `axisA` n'existe pas dans l'état envoyé, la page ne crée rien. Comportement historique, quelle que soit la 4e valeur des rapports. |
| **Configuré, A inconnu** | Réglage posé, mais le dernier rapport ne porte pas une 4e valeur entière, ou il a plus de 2,5 s, ou `$13` n'est pas lu à 0 | `axisA: { state: 'unknown', scale: 'unqualified' }` ; la page écrit « A — ». |
| **Disponible** | Réglage posé et le dernier rapport porte A | `axisA: { state: 'available', mpos, wpos, wco, rested, scale: 'unqualified' }` ; la page écrit les valeurs en degrés. |

### Serveur

| Fichier | Changement |
|---|---|
| `src/server/services/touch/report-proof.js` | Ajouts en fin de fichier, **rien de ce qui existait n'est touché** : `axisAEnabled(config)` ; `readAxisA(raw)`, lecture stricte du 4e nombre du champ de position et du champ `WCO:` de la ligne brute (mêmes règles que X, Y, Z : champ entier et seul) ; `createAxisA({ clock })`, qui tient pour A sa propre valeur datée, son propre compteur de repos et son propre décalage. `readStatus` et `createProof` (preuves C1) rendent exactement ce qu'ils rendaient. |
| `src/server/services/touch/job-service.js` | Quatre points : l'import ; l'appel `axisA.status` après `proof.status`, **seulement si le réglage est posé** ; `r.axisA = null` au redémarrage de la carte ; la clé `axisA` dans l'état envoyé, seulement si le réglage est posé. |

Règles de l'état A :

- **Repos** : le compteur ne monte que si ce rapport et le précédent portent A tous les deux, dans le même repère, disent Idle et donnent la même valeur (± 0,01). Un rapport sans A le remet à zéro : **4 → 3 → 4 valeurs vaut un rapport au repos, pas deux.**
- **Décalage** : la valeur pièce de A est la valeur machine moins le 4e nombre du dernier `WCO:`. Un `WCO:` à trois valeurs ou abîmé rend la valeur pièce **inconnue**, jamais 0.
- **Redémarrage de la carte** (bannière) : tout ce qui était su de A est jeté, décalage compris.
- **Échelle** : toujours « non qualifiée ». L1 ne qualifie rien ; `$103=800` n'a pas été vérifié (lecture de la carte).
- A n'entre pas dans `coordinates` (toujours x, y, z) : plusieurs écrans recopient ces objets clé par clé.

### Page

| Fichier | Changement |
|---|---|
| `touch/app.js` | `paintAxisA` : quand l'état porte `axisA`, une ligne `#home-axis-a` est créée dans la carte « Travail » de l'écran 5 · Usinage, sous X, Y, Z : « A 20.250 ° · Machine A 30.250 ° · échelle non vérifiée ». Inconnu, ou rapport périmé : « A — ». Sans la clé, rien n'est créé ; si la clé disparaît, la ligne est cachée. |
| `touch/ui-2027.css` | Le style de cette ligne, et trois règles qui laissent la carte grandir d'une ligne **seulement quand la ligne existe** (classe `home-coords--a` posée par `app.js`). |
| `touch/i18n-messages-machine.js` | « échelle non vérifiée » / « scale not checked » / « escala sin comprobar ». |

Aucun bouton, aucune requête : le banc le vérifie.

## Preuve que rien ne change sans le réglage

1. **Réglage absent, code ancien** : le serveur n'appelle pas le suivi de A et n'ajoute pas la clé ; la page ne crée rien.
2. **Rejeu octet pour octet** (`axis-a-l1.test.js`, banc du lot C1, vrai parseur, vrai service) : la même séance (pas X, pas Z, pas A refusé, maintien continu Y et relâchement, chargement, cadrage, attente sans rapport, départ) est jouée avec des rapports à **3 valeurs**, à **4 valeurs avec A = 0**, à **4 valeurs avec A qui change à chaque rapport**, réglage absent. Les octets écrits vers la carte, les refus et l'état envoyé à la page sont **identiques** dans les trois cas. Seuls les identifiants tirés au hasard et les dates d'horloge murale sont neutralisés avant comparaison.
3. **Réglage posé** : mêmes octets écrits, mêmes décisions ; l'état envoyé ne diffère que par la clé `axisA`.
4. **Suites existantes** : aucune attente retouchée. Le banc `support/c1-bench.js` reçoit trois options nouvelles (`a`, `wcoA`, `config`), sans effet quand elles sont absentes ; les 73 tests C1 passent tels quels.
5. **Empreintes du corpus** (33 programmes) : inchangées.

## Tests de la livraison initiale (avant les corrections ci-dessous)

| Suite | Résultat |
|---|---|
| `npx jest src/server/services/touch src/server/services/cncengine src/server/api grbl-simulator --coverage=false` | 68 suites, 2022 tests, tous passent. |
| `node examples/cncjs-touch/verify-project.cjs` | 236 / 236 (dont `test-axis-a-l1.cjs`, ajouté à sa liste). |
| ESLint sur les fichiers `src/server` touchés | Aucune erreur. |
| `node examples/cncjs-touch/browser-run.cjs --strict --only e2e,v2` | Voir « Harnais de navigateur ». |

`axis-a-l1.test.js` (32 tests) : lecture de la ligne brute (3, 4, 5, 6 valeurs ; `WCO:` à 4, à 3, abîmé ; position abîmée ; deux champs de position ; champ accessoires `A:` qui n'est pas l'axe) ; le lecteur X Y Z rend ce qu'il rendait ; le réglage vaut `true` ou rien ; les trois états par le vrai service ; 4 → 3 → 4 ; `WCO:` 4 → 3 ; champ abîmé ; péremption ; A qui tourne ; carte en positions pièce (`$10=0`) ; `$13=1` et `$13` non lu ; bannière ; port fermé ; les rejeux.

`test-axis-a-l1.cjs` (page, FR / EN / ES) : rien sans la clé ; valeurs et mention ; valeur pièce inconnue seule ; « A — » ; rapport périmé ; clé qui disparaît puis revient ; aucune requête ; le code d'affichage ne crée ni bouton ni écouteur.

## Captures

Hors arbre, dans `C:\Users\damou\AppData\Local\Temp\claude\69ebf499963b5699\46f050f4-71a8-4363-a194-280000d1f5f5\scratchpad\axe-a\` : douze images `L1-<v1|v2>-<1366x911|1366x768>-<sans-reglage|disponible|inconnu>.png`, les mesures dans `L1-captures.json`, le script `capture-axis-a.cjs`. Chrome sans fenêtre, port de débogage 9231, profil propre supprimé à la fin.

Ce que j'y ai regardé : dans les quatre formats, la ligne A tient sous X, Y, Z dans la carte « Travail », la carte grandit de 24 à 26 px, rien ne déborde (aucun défilement horizontal, X Y Z à la même place), et sans le réglage l'écran est celui d'avant. Performance v2 n'existe qu'à partir de 1366 × 911 : à 1366 × 768 la même page s'ouvre en v1, les images « v2-1366x768 » montrent donc la v1 sur l'autre banc.

**Limite de ces captures** : les bancs de page du dépôt n'ont pas le réglage. La clé `axisA` y est ajoutée à l'état **dans la page**, avec la forme exacte que le serveur produit (prouvée par Jest). Ce sont des captures du rendu, pas d'une chaîne serveur → page de bout en bout.

Premier essai rejeté : A écrit dans le titre de la carte (« TRAVAIL · G54 A 20.250 ° … ») poussait Y et Z hors de la carte à 1366 × 768. C'est la capture qui l'a montré, d'où la ligne à part.

## Harnais de navigateur

`node examples/cncjs-touch/browser-run.cjs --strict --only e2e,v2` : le harnais sort en échec avec **16 défauts, les mêmes, mot pour mot, que ceux de `../plaque/HARNAIS-CONNU.md`** (et que ceux relevés pour L0). **Aucun défaut nouveau.** Ses bancs n'ont pas le réglage : il prouve que les écrans d'une machine sans axe A n'ont pas bougé, pas que la ligne A est bien placée (cela, ce sont les captures ci-dessus).

## Écarts avec la conception

1. **A hors de `coordinates`** : la conception disait `coordinates.*.a`. Plusieurs écrans recopient `coordinates.wpos` clé par clé (contrôle de course, projets, confirmation du zéro) ; une clé en plus aurait pu changer leur comportement. A est donc publié à part, dans `axisA`.
2. **`readStatus` intact** : la conception disait « `readStatus` rend le 4e nombre à part ». Un test C1 compare son résultat entier ; un lecteur voisin, `readAxisA`, évite de le toucher.
3. **`qualified103` non lu** : la conception prévoyait « échelle qualifiée » quand `$103` égale une valeur du réglage. L1 ne qualifie rien, comme demandé : la mention est toujours « non vérifiée », et `$103` / `$113` ne sont pas ajoutés aux réglages envoyés à la page.
4. **Une ligne, dans la carte « Travail »** : la carte « Machine » n'est pas affichée sur cet écran dans les formats mesurés ; la valeur machine de A est donc sur la même ligne que la valeur pièce.
5. **Simulateur** : l'option « 4e valeur » de `grbl-simulator.js` n'a pas été ajoutée ; le banc C1, qui passe chaque ligne au vrai parseur, la remplace pour ce lot.

## Non fait, non vérifié

- **Aucun essai sur la tablette ni sur la carte.** Protocole « L1 axe A » de `../refonte/PROTOCOLE-ESSAI.md`, sans mouvement.
- **Que la 4e valeur est bien l'axe A, et en degrés** : seul un mouvement le dira (T1 à T3). L1 l'affiche avec la mention « échelle non vérifiée ».
- L'écran 3 · Zéro pièce (lignes X, Y, Z avec leurs boutons de zéro) ne montre pas A : il viendra avec L2.
- Les écrans de palpage, de contrôle et le journal ne montrent pas A.
- La page v1 de la RT laser n'a pas été regardée à part ; sans le réglage elle ne reçoit rien.
- Le rendu en anglais, en espagnol et en grand texte n'a pas été capturé (les textes sont prouvés par le banc, pas leur place à l'écran).
- La cadence réelle du `WCO:` à quatre valeurs sur la carte : entre deux `WCO:`, la valeur pièce de A vient du dernier reçu.

## Après les relectures du code

Corrections commencées par l'auteur précédent, puis **terminées le 28 novembre 2026 par Astra (gpt-6-astra)**. Le [sixième avis](AXE-A-AVIS-ASTRA-6.md) est recopié intégralement, avec un titre et des liens relatifs ; son verdict historique « à revoir » est conservé. Les résultats ci-dessous concernent les modifications non commitées, sans installation.

### Fait

- **Unité et séance de A** : le service observe les réponses `$13` du vrai parseur. Le cache de réglages conservé par GrblRunner après une bannière ne suffit plus. Changement d'unité, unité inconnue, bannière ou reset demandé invalident position, décalage et repos. Un aller-retour `$13=0 → 1/inconnu → 0`, même sans rapport ou publication intermédiaire, ne fait pas réapparaître les anciennes valeurs.
- **Après confirmation de `$13=0`** : nouveau rapport A obligatoire ; l'autre repère attend un nouveau WCO.A, dans ce rapport ou après. Un WCO reçu avant le premier A ne suffit pas. Le rejeu demandé donne bien : pouces → inconnu ; `$13=0` seul → inconnu ; A=25,4 sans WCO → machine=25,4, pièce inconnue, jamais 24,9.
- **Reset demandé** : notification synchrone juste avant chacun des resets existants dans `halt.js`, `block-probe.js`, `plate-probe.js` et `job-service.js`. A reste inconnu jusqu'à la bannière, puis une nouvelle lecture `$13=0` et de nouveaux rapports. Les huit tests de `axis-a-reset.test.js` observent l'invalidation avant l'écriture ; avec/sans réglage, ils comparent les octets, leurs horaires et l'état publié hors A. Aucun reset supplémentaire, aucune attente ajoutée, aucune garde de mouvement modifiée. `readStatus` et `createProof` restent intacts ; attentes des tests C1 et halt inchangées.
- **Réglage à chaud** : suppression observée par rapport ou publication → suivi effacé ; remise → état neuf. Le contrôle `seen !== r.reports - 1` est aussi testé directement pour un rapport manqué. Le cas reset pendant la désactivation, puis réactivation avant bannière, reste inconnu.
- **Rejeu de séance** : six combinaisons, rapports XYZ / XYZA nul / XYZA variable, réglage absent ou actif. Les empreintes déterministes et temps du banc restent comparés ; seuls les chemins des identifiants aléatoires et dates réelles sont neutralisés. Le départ fournit `revision`, vérifie exactement le refus pour état trop ancien sans écriture, puis un départ accepté, `START` unique et workflow `running`.
- **Page FR / EN / ES** : « échelle non vérifiée » reste visible. L'attribut d'aide `title` précise « Position rapportée par la carte ; orientation réelle du mandrin non vérifiée. » sans ajouter une ligne. Le texte ne dépend pas de `rested` ; il ne présente jamais le repos rapporté comme un maintien mécanique.
- **V2 1366 × 911** : le banc résout la cascade réelle, où `responsive.css` avec `#screen-home` impose déjà `overflow:auto` à `.job-metrics`. Budget disponible : **663 px** ; socle avec A **560,4 px** en travail/pause, **629,2 px** avec deux raisons d'alarme d'une ligne. Les messages plus longs défilent ; la carte A a une hauteur automatique et un débordement visible. Calcul et limites détaillés dans [le protocole, section L1 axe A](../refonte/PROTOCOLE-ESSAI.md).
- **Installation et essai** : protocole corrigé pour le réglage relu à chaud dans les deux sens, sans redémarrage serveur. Rechargement forcé du kiosque à l'installation, car le cache `v2v` reste inchangé.

### Vérifications de cette reprise

| Vérification | Résultat |
|---|---|
| `npx jest src/server/services/touch src/server/services/cncengine src/server/api grbl-simulator --coverage=false` | **69 suites / 2044 tests réussis**, 0 échec ; sortie naturelle 0, 92,381 s. |
| `node examples/cncjs-touch/verify-project.cjs` | **236 / 236 contrôles réussis**, sortie 0, sans navigateur ni essai matériel. |
| `npx eslint` sur les huit fichiers `src/server` modifiés ou ajoutés | **0 erreur, 0 avertissement**, sortie 0. |
| Tests A serveur | **46 tests L1 + 8 tests reset**, inclus dans la suite complète. |
| Contre-épreuves | Les tests échouent avant correction pour bannière/unité, WCO précédant A et reset pendant OFF. Invalidation `drop` neutralisée : 8 tests reset échouent ; contrôle de continuité `seen` retiré : 1 test échoue. L'ancienne normalisation fait échouer 1 test, l'omission de `revision` les 2 rejeux. Suppression de l'aide, ajout d'une ligne d'aide ou retour forcé à `overflow:hidden` font échouer le banc page. Copies temporaires supprimées. |

Sous PowerShell, `npx.ps1` est bloqué par la stratégie locale : commandes exécutées avec **`npx.cmd`**, sans modifier cette stratégie. Les messages Node sur `localStorage` et les journaux d'erreurs volontairement simulées n'ont pas empêché la réussite de Jest.

### Écarts et non vérifié

- Deux tables internes faibles observent passivement l'unité et le reset même si le réglage est absent, pour ne pas réutiliser une séance perdue lors d'une activation à chaud. Cela n'ajoute aucune écriture, aucun délai, aucun champ publié sans réglage et n'alimente aucune garde. Si le service n'a jamais observé `$13` dans la séance, A reste inconnu jusqu'à une lecture normale des réglages ; le suivi n'en déclenche aucune.
- Le banc C1 abonne maintenant le service **avant** sa bannière et ses réglages simulés, afin qu'il reçoive effectivement ces événements. Aucun test C1 ou halt existant, ni aucune attente de ces tests, n'a été retouché.
- L'aide commencée sur une ligne supplémentaire a été remplacée par `title` : `ui-2027.css` retrouve son contenu commité et `performance-v2.css` n'a pas besoin de correction. Les calculs portent sur le texte normal ; ils ne mesurent pas les glyphes ni les rectangles d'un navigateur.
- **Aucun navigateur lancé pendant cette reprise.** Harnais navigateur et captures historiques ci-dessus non rejoués. Restent à vérifier : rendu réel FR/EN/ES et grands textes, aide native sur kiosque tactile, défilement tactile, rechargement forcé et chaîne serveur → page.
- **Aucun accès machine/tablette, aucune commande réseau vers la machine, aucun essai matériel.** Axe réellement rapporté, unité angulaire, orientation du mandrin, maintien et cadence WCO réels non qualifiés. Aucun PNG ajouté, aucun commit ni push.
