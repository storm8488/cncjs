# Axe A, lot L4 : programmes avec A (indexage et usinage enroulé), conception (révision 4)

28 novembre 2026. Arbre `cncjs-wt/A`, branche `feat/axe-A` (base `d7e13951`, identique à master `64e6f10a` et à la tablette). Remplace le § 3 « L4. Programmes avec A : indexage seul » de `AXE-A-CONCEPTION.md` révision 3. **Conception seule, rien de codé.** Chemins relatifs à `src/server/services/touch/` (serveur) et `examples/cncjs-touch/touch/` (page). Document **consolidé** : il remplace entièrement les révisions 1 à 3.

## Historique des contre-avis

| Avis | Points et suite |
|---|---|
| 13 | Détection A contournable, repère, liste blanche, tenue/repérage, perte A en programme, plage, Y, vitesse, identité 3 axes : tous repris (§ 2 à § 8). |
| 14 | Texte brut contourné par commentaires, modes hérités, surveillance, Y à deux contrats, tolérance L2, grammaire, T9 : repris (§ 2, § 3, § 7, § 10). |
| 16 | `resumePlan` aussi suspendu, interdiction revérifiée après chaque lecture (§ 7). Espaces dans un mot (`X-1 00` = `X-100` pour Grbl) : refusés pour tout fichier, A configuré (§ 2.2). WCO présent sans A = perte (§ 7). Fin normale en G55…G59 : comparaison WCO arrêtée dès l'envoi de `M2`/`M30` (§ 7). Borne A = hypothèse conservatrice, T7 non fait (§ 0). |
| 15 | **Arcs** (cercle complet sans mot d'axe ; Y bougé par un arc sans mot Y) : **tous les arcs refusés** dans un fichier avec A (§ 2). Pertes `holds`/`qualified103` : ajoutées (§ 7). Texte compact : `G 2 8` = G28 (§ 2.1). Preuve L2 en Run/Hold et fin normale (§ 7). Minuterie retardée par une analyse (§ 7). Classification clarifiée (§ 3). |

## 0. Faits

| Fait | Effet |
|---|---|
| L'opérateur veut des fichiers **Aspire en mode enroulé** (Y enroulé en A) et l'indexage (« Indexage + enroulé », 28 nov.). | Lignes A combinées à X et Z admises. |
| `$103=53.333` qualifié ; `.cncrc` `touch.axisA.qualified103 = 53.333`. | Échelle (contrôlée par L3). |
| `$133=36000`, `$20=1` : on **suppose** que la carte borne A à MPos `[-36000, 0]` (hypothèse conservatrice de L2/L3 ; T7 non fait, `L2-L3-RAPPORT.md:11`). | Dépasser serait `ALARM:2`, position perdue : la plage est contrôlée comme si la borne existait. |
| `$1=255` posé et relu le 28 nov. à 20 h 20 (accord « Oui, $1=255 »). T5 à faire par l'opérateur. | `holds` posé après T5. |
| **Aujourd'hui un programme avec A part sous les seules gardes ordinaires** : L0 avertit (`program-check.js:1076-1082`), ne bloque pas ; la reprise à une ligne est refusée (`resume.js:581`). Confirmé par Astra 13, 14, 15. | L4 refuse tout ce qui n'est pas admis. |
| Aspire en mode enroulé linéarise les arcs ; aucun fichier enroulé réel n'est encore disponible (« Finition 3D 3 » est en 3 axes). | Arcs refusés sans perte pour l'enroulé ; corpus synthétique pour les tests, échantillon réel demandé. |

Avance : Touch ne calcule pas la vitesse réelle sur la pièce (dépend du diamètre et de la métrique de la carte, non qualifiée).

## 1. Portée

**Tous** les effets de L4 sont conditionnés à `touch.axisA.enabled`. Sans lui : L0 inchangé, aucune nouvelle garde, aucun texte ; rejeux exigés (commandes, décisions, chronologie, interface identiques ; `AXE-A-CONCEPTION.md` § 5).

## 2. Lecture des lignes

### 2.1 Deux textes par ligne

- **Texte envoyé** : celui que le contrôleur envoie déjà (`lineMode: 'stripped'`, `GrblController.js:410`). **Ses octets ne changent pas.**
- **Texte interprété** : le texte envoyé, puis **tous les espaces retirés** et mis en majuscules — ce que Grbl lit (`G 2 8` = `G28`). La fonction qui produit le texte envoyé est extraite dans un module partagé et appelée telle quelle par l'analyse ; le texte interprété en dérive. Un rejeu prouve que l'analyse et le contrôleur produisent le même texte envoyé sur tout le corpus.

### 2.2 Avec A configuré, pour tout fichier (avec ou sans A)

Sur le **texte brut** : `[`, `#`, ou `%` en tête de ligne → refus. Sur le **texte interprété** : mot B ou C ; `G28`, `G30`, `G28.1`, `G30.1` ; ligne commençant par `$` → refus. Sur le **texte envoyé** : un espace à l'intérieur d'un mot (entre la lettre et son nombre, ou au milieu du nombre : `X-1 00`, `G 2 8`) → refus, pour que le contrôle X Y Z existant lise exactement ce que lit Grbl. Conséquence assumée : sur la tablette, un fichier 3 axes avec expressions CNCjs est refusé (Aspire n'en produit pas).

### 2.3 Fichier avec A (au moins un mot A dans le texte interprété) : liste blanche

Chaque ligne interprétée ne contient que :
- `G0`, `G1`, `G17`, `G21`, `G90`, `G94`, le repère prouvé (§ 4) ;
- `M3`, `M4`, `M5`, `M8`, `M9` ; `M2` ou `M30` (rien d'exécutable après) ;
- `X`, `Y`, `Z`, `A`, `F`, `S`, `T`, `N` ;
- nombres finis ; **un seul mot par lettre de paramètre**, **un seul G ou M par groupe modal** ; plusieurs G de groupes différents admis (`G21 G90 G94 G1 A90 F360`).

Refusés n'importe où : tout autre G ou M, dont **`G2`, `G3`** (arcs : géométrie non analysée sans mot d'axe, Y déplacé sans mot Y), `G18`, `G19`, `G20`, `G38.x`, `G53`, `G80`, `G91`, `G93`, `G10`, `G92`, `G92.x`, `M6`, un repère autre que le prouvé ; toute autre lettre.

Ordre exigé : `G21`, `G90`, `G94` fixés avant le premier mot A ; **un mode `G0`/`G1` fixé avant tout mot X, Y, Z ou A** ; `F` positif présent au plus tard sur la première ligne en `G1` ; chaque `F` suivant positif et fini.

## 3. Deux contrats

Une **ligne A** est une ligne interprétée qui porte un mot A.
- **Enroulé** : au moins une ligne A porte aussi X ou Z. Alors **aucun mot Y après le premier mot A** (Y placé avant). Les arcs étant refusés, Y ne bouge plus après le premier A. Les lignes A seules (A, sans X ni Z) sont admises.
- **Indexage** : aucune ligne A ne porte X, Y ni Z (G modaux, `F`, `N` admis). X Y Z libres sur les autres lignes.
- Une ligne A ne porte jamais Y (dans les deux contrats).

Tout fichier avec A est donc exactement l'un des deux. L'écran Contrôle nomme le contrat.

## 4. Repère et plage A machine

- Le fichier ne peut sélectionner **que le repère actif dont le WCO A est prouvé (L2)** ; sans sélection, le repère actif (lu par `$G`) est celui prouvé.
- `G90` fixé, repère unique : chaque A est une position pièce absolue ; cible machine = `A + wcoA`. Une ligne sans A ne change pas MPos A.
- Position initiale : MPos A (rapport récent au repos) dans `[-$133, 0]`.
- Chaque cible : `−$133 + 0,02 ≤ A + wcoA ≤ −0,02` (marge couvrant les 0,0100004° acceptés par L2, `work-offset.js:466`) ; valeurs brutes, sans arrondi d'affichage ; `$133` fini, positif ; `$20=1`.
- Décalage A inconnu ou non prouvé : refus.
- Premier A à plus de 360° de la position actuelle : avertissement « La machine déroulera n tours avant de commencer ».

## 5. Refus et moments du contrôle

Refus serveur propres (`rotaryRefusals`), **hors verdict de course, non dérogeables**, code `ETOUCH_START_ROTARY` avec ligne et motif, contrôlés à la préparation du ticket **et** dans `readyFor('start')`. Le hors course X Y Z garde son traitement existant (`outside`).

## 6. Conditions de départ (fichier avec A, mêmes deux moments)

1. A disponible, au repos (`stillA ≥ 2`), échelle qualifiée (`$103` = `qualified103` ± 0,001).
2. **Tenue** : `$1=255` lu depuis la dernière bannière, avec provenance, **et** `touch.axisA.holds: true` (posé après T5). Refus `ETOUCH_START_ROTARY_HOLD`.
3. **Repérage** : un « Zéro A ici » réussi **après** la lecture de `$1=255`, et depuis la dernière bannière, alarme, perte de A, perte de liaison, redémarrage du serveur, ou changement lu de `$1`, `$103`, `$13`, `$20`, `$133`, ou de `holds`/`qualified103`. Une écriture console `$…=` invalide les réglages A et le repérage ; une relecture `$$` aux mêmes valeurs ne retire rien.
4. `$1` rejoint les réglages A suivis.
5. `$G` récent au repos : `G21`, `G94`, repère = repère prouvé.
6. `$113` lu, positif ; `$20=1` ; `$133` lu.

## 7. Pendant le programme (fichier avec A)

- **Surveillance attachée au programme** dès `gcode:start`, avec les valeurs capturées à cet instant (WCO A, réglages, `holds`, `qualified103`, repère) ; elle ne dépend plus de `enabled` ensuite.
- **Perte A mémorisée** (`aLost`, effacée seulement au départ suivant), posée en `running` ou `paused` par : aucun rapport à 4 valeurs depuis plus de **1 s** (minuterie, et âge du dernier rapport vérifié à chaque rapport reçu) ; rapport à 3 valeurs ; bannière ; alarme ; changement lu d'un réglage A ; `holds` devenu faux ou `qualified103` changé (relecture de `.cncrc`) ; un `WCO:` reçu dont A diffère de la valeur capturée de plus de 0,01, **ou un `WCO:` présent dont la 4e valeur manque ou est invalide** (distinct d'un rapport sans champ `WCO:`) ; la preuve L2 n'est **pas** réévaluée avec son exigence Idle. Une restauration ultérieure ne lève pas `aLost`.
- **Effet** : `!` aussitôt, puis le chemin d'arrêt existant ; message « Axe A perdu pendant le programme : arrêt demandé. »
- **Fin normale** : dès que la ligne `M2`/`M30` est envoyée, la comparaison `WCO:` s'arrête (ces codes rechargent G54, `GrblController.js:1374`) ; les autres pertes (rapport à 3 valeurs, minuterie, bannière, alarme, réglages) restent surveillées jusqu'à l'arrêt du workflow, puis la surveillance est désarmée **avant** que `sender.end` invalide le décalage (`job-service.js:714`). Une fin normale n'est jamais une perte.
- **Analyses suspendues** : pendant un programme avec A, `checkFile`, le chargement d'un fichier et **`resumePlan`** sont refusés (« Analyse impossible pendant un programme avec A ») ; l'interdiction est revérifiée **après chaque attente de lecture de fichier**, juste avant le calcul (`job-load.js:157`, `job-service.js:2503`).
- **Reprise (`~`)** : `readyFor('resume')` refuse si `aLost`, ou si A n'est pas disponible, qualifié, tenu, repéré. En Hold, pas d'exigence de repos `stillA` : un rapport à 4 valeurs récent suffit.
- Reprise à une ligne : refusée (L0). Cadrage, palpages : inchangés (L2).

## 8. Ce que voit l'opérateur

- **Contrôle** : contrat (« Indexage » ou « Enroulé ») ; « Axe A : de a1° à a2° (machine m1° à m2°, course 0 à −$133°) » ; plage Y ; « Volume balayé autour du mandrin non vérifié : pièce, mors, bridage, câbles. » ; « Touch ne calcule pas la vitesse sur la pièce. »
- **Refus** : ligne et motif, FR / EN / ES.
- **Durée** : `null` pour tout fichier avec A, quelle que soit sa taille ; progression par lignes, y compris sous 2 000 lignes (`job-dashboard.js:298`).
- **Suivi** : position A ; « Avance rapportée … » sans unité.
- **Tracé** : « Aperçu sans la rotation A ».
- **Confirmation** : contrat, plage A, tenue, repère.

## 9. Tests

- Jest : chaque refus des § 2.2, 2.3, 3, 4 à la préparation **et** au départ, avec et sans dérogation ; `G0 X['('.length] A90`, `G2(note)8`, `G 2 8`, `B(note)90`, `(note)$H` refusés ; `G2 I200 J0` dans un fichier avec A refusé ; `Y` après le premier A d'un enroulé refusé ; G55 avec repère prouvé G54 refusé ; mode non fixé avant un `Z-5` refusé ; chaque condition du § 6 ; zéro A antérieur à `$1=255` refusé ; écriture console `$1=25` puis départ refusé ; relecture `$$` identique : départ admis ; plage : `−0,02` admis, `−0,019` refusé, pareil en bas ; MPos initiale hors course ; un indexage et un enroulé valides partent ; T9 (`G21 G90 G94 G1 A90 F360`) admis ; pertes du § 7 une à une en `running` et en `paused` : `!`, arrêt, `aLost`, reprise refusée, restauration sans effet ; fin normale sans perte ; analyse refusée pendant un programme A ; sans A configuré : corpus identique.
- Simulateur `/tmp/ttyGRBL` : indexage et enroulé de bout en bout, pause, reprise, arrêt.
- Bancs de page FR/EN/ES : Contrôle, refus, confirmation, durée nulle sur un petit fichier.

## 10. Essais réels (opérateur, dans l'ordre)

1. **T5** : au repos depuis 10 s, tourner le mandrin à la main : tenu. Puis `holds: true`.
2. Pas A jusqu'à MPos A = −180, « Zéro A ici ».
3. T9 : `G21 G90 G94 G1 A90 F360` (cible machine −90), chronométré (15 s nominales).
4. Indexage 4 faces, fraise en l'air, mandrin vide.
5. Fichier Aspire enroulé court, fraise en l'air (Z +10 mm).
6. Bois tendre.

## 11. Hors champ

Arcs dans un fichier avec A, tracé enroulé, `G93`, Y et A sur une ligne, vitesse sur la pièce, reprise à une ligne avec A, B et C, réglages carte écrits par Touch, continu A, `M6`.
