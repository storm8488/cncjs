# Axe A — L4, programmes d’indexage et enroulés

28 novembre 2026. Réalisation locale dans `cncjs-wt/A`, suivant `L4-CONCEPTION.md` révision 4 consolidée, historique 16 compris, et les avis Astra 13 à 16. Aucun commit, aucune modification de `.git`, de la tablette, de `.cncrc` ou de la carte. Aucun accès à `192.168.x.x`, aucun contact machine. Les seuls échanges navigateur utilisent une fixture locale isolée sur `127.0.0.1`.

## Résultat

L4 est implémenté côté analyse, service, surveillance et page. Il admet l’indexage et les mouvements X/Z/A enroulés selon les deux contrats. Les refus A restent distincts du verdict de course XYZ et ne peuvent pas être levés par une dérogation de course. Les mêmes règles sont contrôlées à la préparation et juste avant le départ, après la relecture du fichier.

Les faits machine sont ceux fournis par l’opérateur : `$103=53.333` qualifié, `$113=2000`, `$123=50`, `$133=36000`, `$20=1`, `$13=0`, `$1=255` posé et relu le 28 novembre, A sans capteur. Ils n’ont pas été revérifiés ici. **Avec la configuration actuelle sans `touch.axisA.holds`, les programmes A restent refusés.** Le zéro A et les pas L3 restent accessibles selon leurs propres conditions. Le logiciel n’ajoute jamais `holds` de lui-même.

## Réalisation

- `grbl-sent-line.js` extrait exactement le `parseLine` historique (`flatten:true`, `lineMode:'stripped'`). Le contrôleur conserve sa traduction d’expressions avant ce nettoyage. L’analyse L4 refuse les expressions sur le brut, utilise le même nettoyage puis un texte compact uniquement pour interpréter. Aucun changement des octets envoyés. Les rejeux passent par le vrai filtre du contrôleur et le vrai Sender.
- `rotary-program.js` applique les interdictions globales avec A configuré, la liste blanche complète, l’unicité des paramètres/groupes modaux, les modes et F explicites, la terminaison, les deux contrats et les restrictions Y. Les arcs sont refusés, y compris `G2 I200 J0` sans mot d’axe. Les nombres débordant vers l’infini sont refusés.
- La plage machine est calculée avec les valeurs brutes et la preuve A du repère : `A + WCO A`, marge intérieure de 0,02°, position initiale dans `[-$133,0]`. Les réglages utilisés pour A sont les lectures de la génération courante, pas un cache optimiste. L’hypothèse de course reste conservatrice : T7 n’est pas acquis.
- `axis-a-program.js` porte les conditions de départ, le repérage tenu et la surveillance. `$1` rejoint les réglages suivis. Un zéro réussi avant la lecture de `$1=255`, ou avant la déclaration `holds`, ne devient pas rétroactivement un repérage tenu. Les changements lus, écritures console de réglages, pertes A et changements de configuration invalident le repérage. Une relecture identique conserve celui-ci.
- La veille est attachée au programme au démarrage et persiste si `enabled` est ensuite retiré. Elle compare les réglages et la configuration capturés, les rapports A et le WCO explicite. Un champ WCO absent n’est pas une perte ; un WCO présent sans A valide l’est. La fraîcheur est contrôlée avant d’accepter chaque nouveau rapport et par une supervision de 50 ms, seuil strictement supérieur à une seconde.
- Une perte en marche ou en pause verrouille `aLost`, envoie `!` avant `gcode:stop`, puis utilise le chemin existant d’attente du repos/réinitialisation. Une restauration ne lève pas le verrou. La reprise est refusée ; hors perte, une reprise Hold exige un rapport A récent, sans exiger les deux rapports Idle. Le verrou ne s’efface qu’au prochain départ effectif, y compris un retour à un programme XYZ.
- Dès l’émission de M2/M30, seule la comparaison WCO cesse. Les écritures numériques équivalentes (`M2.0`, `M+30`, etc.) sont reconnues. Les autres pertes restent surveillées jusqu’à l’arrêt du workflow. La preuve est invalidée après désarmement ; une fin normale en G55 suivie du WCO G54 ne déclenche pas de perte.
- `checkFile`, chargement et `resumePlan` sont suspendus pendant un programme A, y compris pour un fichier XYZ. L’interdiction est répétée après la lecture asynchrone avant le calcul. L’upload classique est également refusé tant que cette veille est active.
- La page traduit contrat, plages A/Y, ligne et motif de refus, tenue/repère dans la confirmation, avertissements de volume et de vitesse, aperçu sans rotation et perte A. La durée est inconnue ; les petits fichiers progressent aussi par lignes. Le suivi, ses courbes et son bandeau affichent l’avance rapportée sans unité.

## Preuves et couverture du § 9

Les attentes des tests historiques n’ont pas été modifiées. Aucun ancien comportement L0 avec A configuré n’a nécessité de modifier une attente : les cas L4 sont dans de nouveaux fichiers. Sans activation A, les rejeux L0/L1/L2/L3 conservent les commandes, instantanés, décisions, refus et chronologies ; l’analyse L4 n’ajoute aucun champ public. Avec A configuré, un programme XYZ sans nouvelle interdiction n’acquiert pas de liste vide supplémentaire dans son instantané.

| Exigence | Banc et preuve |
|---|---|
| Refus syntaxiques, modes, contrats et repère aux deux décisions, avec/sans dérogation | `axis-a-l4-refusals.test.js` : 61 cas de base × 4, complétés par les plages et preuves ; 258 tests |
| `X-1 00`, `G 2 8`, `G2(note)8`, `B(note)90`, `(note)$H`, `G0 X['('.length] A90`, `G2 I200 J0` | Table `support/axis-a-l4-cases.js`, analyse réelle et service réel |
| Grammaire, contrats, marges 0,02/0,019, contexte absent/faux, corpus | `axis-a-l4-program.test.js` : 178 tests |
| Texte envoyé identique | `axis-a-l4-sender.test.js` : 38 tests, corpus et contre-exemples, vrai filtre et vrai Sender ; les deux programmes valides arrivent octet pour octet au puits série |
| Conditions § 6, zéro antérieur à la tenue, écriture `$1=25`, relecture identique, T9, départs valides, bornes et relectures | `axis-a-l4-conditions.test.js` : 37 tests, vrai GrblRunner/service/D2 et transaction L2 |
| Pertes une à une en running/paused, `!` avant arrêt, restauration sans effet, reprise refusée | `axis-a-l4-loss.test.js` : 64 tests au total, comprenant pertes de position, silence, bannière, alarmes, six réglages, `holds`, qualification et WCO absent/invalide/débordant |
| Fin normale et fenêtre sender.end → workflow.stop | Même banc, terminaisons numériques en G55, pertes toujours actives avant stop, aucun faux événement « terminé » lors d’une perte dans cette fenêtre |
| Analyses et resumePlan, courses pendant la lecture | Bancs conditions/pertes : les trois entrées en running/paused ; départ d’un programme A pendant la lecture, refus avant analyse |
| Simulateur indexage/enroulé | `grbl-simulator/__tests__/axis-a-l4-programs.test.js` : 5 tests avec vrai service, contrôleur, Sender et parseur, zéro L2 préalable, pause/reprise/arrêt et fin G55/M30 |
| Interface FR/EN/ES et identité sans activation | Banc DOM L4 et banc navigateur ; L0/L2/L3 conservés |

L’enroulé synthétique comporte notamment `G1 X12.300 Z-1.250 A47.330 F1000.0`. Le simulateur traite A uniquement avec son option `axisA:true` ; son comportement trois axes par défaut est conservé.

## Écarts et choix prudents

1. **Ordre réel de fin du contrôleur.** `sender.end` précède son attente finale Idle puis `workflow.stop`, contrairement à l’ordre suggéré par la formulation du § 7. Pour A, l’invalidation du décalage **et l’annonce de fin** sont donc reportées à l’arrêt du workflow. La veille reste active entre les deux ; une perte n’est pas journalisée comme un travail terminé. Le comportement sans programme A est inchangé.
2. **Directives CNCjs.** `%wait` est déjà refusé par la bibliothèque avant le chargement. Cette protection antérieure est conservée et testée à ce moment ; aucun ticket n’existe à éprouver ensuite. `%` seul est bien éprouvé aux deux décisions L4. De même, D1 interdit déjà un ticket de dérogation pour certaines expressions/commandes système : les tests conservent ce refus amont et éprouvent ensuite le dernier contrôle L4 avec le ticket ordinaire historique, sans fabriquer de ticket non autorisé.
3. **Fin de bloc.** Par prudence, aucun mot n’est admis après M2/M30, même sur le même bloc ou s’il s’agit seulement de N. `M5 M30` reste admis. Les expressions ne sont jamais évaluées par l’analyse L4. Une syntaxe A abîmée est classée conservativement puis refusée.
4. **Transport simulateur Windows.** `/tmp/ttyGRBL` et `socat` ne sont pas disponibles dans cet environnement. Le banc remplace seulement la connexion série par un lien en mémoire avec `grbl-simulator`, sans socket. La chaîne applicative complète est réelle ; le pilote série et le pont PTY Linux restent non exercés. La métrique XYZ/A du simulateur est synthétique, sans qualification de la vitesse physique.
5. **Cache.** `v2w` est conservé pour ce travail non installé. La règle de `SPEC-REFONTE.md` exige une version commune, changée à chaque version **installée sur tablette** : les 190 références restent cohérentes. Avant installation, faire le changement de version coordonné et recharger le kiosque. Aucun déploiement n’a eu lieu ici.
6. **Navigateur de banc.** Chrome headless a nécessité `CNC_L4_BROWSER_NO_SANDBOX=1` dans cet environnement ; les premiers essais sans cette option se sont arrêtés avant navigation. L’essai final fonctionne, avec profil temporaire, fixture locale et accès externes bloqués. Cela ne constitue pas un essai du kiosque tactile réel.

## Fichiers

- Serveur : `src/server/lib/grbl-sent-line.js`, `controllers/Grbl/GrblController.js`, `services/touch/{axis-a-program,rotary-program,program-check,job-service,job-load,origin-a,report-proof,index}.js`.
- Tests serveur : cinq nouveaux `services/touch/__tests__/axis-a-l4-*.test.js`, `support/axis-a-l4-bench.js`, `support/axis-a-l4-cases.js`.
- Page : `touch/{program-check-view,check-screen,job-controls,job-dashboard,status-strip,i18n,i18n-messages-machine,i18n-messages-refus,refus}.js`, `files-touch.css`, `ui-2027.css`.
- Bancs page : `test-axis-a-l4.cjs`, `test-axis-a-l4-browser.cjs` ; inscription du banc DOM dans `verify-project.cjs`.
- Simulateur : `grbl-simulator.js`, `README.md`, `__tests__/axis-a-l4-programs.test.js`.
- Documents : ce rapport et `design/refonte/PROTOCOLE-ESSAI.md`, section axe A/L4.

## Vérification finale

Toutes les commandes suivantes ont terminé avec un code de sortie 0. Sous PowerShell, `npx.cmd` a été utilisé.

| Commande | Résultat final |
|---|---|
| `npx.cmd jest src/server/services/touch src/server/services/cncengine src/server/api src/server/controllers grbl-simulator --coverage=false` | **96 suites, 3 210 tests réussis**, aucun échec ; 89,017 s. Dont 580 nouveaux tests L4 et 2 630 tests existants |
| `node examples/cncjs-touch/verify-project.cjs` | **239/239 contrôles réussis** ; inclut le nouveau banc L4, cohérence des 190 références de cache |
| `node examples/cncjs-touch/test-axis-a-l2.cjs` | **81 contrôles réussis**, FR/EN/ES |
| `node examples/cncjs-touch/test-axis-a-l3.cjs` | **153 contrôles réussis**, FR/EN/ES ; banc cascade également réussi |
| `node examples/cncjs-touch/test-axis-a-l4.cjs` | **516 contrôles réussis**, FR/EN/ES : contrats, 24 motifs de refus, confirmation, petit fichier, absence de durée, avance rapportée, perte et identité sans activation |
| `$env:CNC_L4_BROWSER_NO_SANDBOX='1'; node examples/cncjs-touch/test-axis-a-l4-browser.cjs` | **306 assertions réussies**, 12 états, Chrome 158, 1366×911 perf-v2. Aucun nouveau défilement, ni chevauchement sur les éléments contrôlés. PNG FR/ES inspectés ; aucune requête externe |
| `npx.cmd eslint` sur les 17 fichiers `src/server` modifiés/ajoutés | **0 erreur**, **1 avertissement préexistant** de notation `['$13']` dans `GrblController.js:745`, ligne non modifiée par L4 |

Les cinq scénarios L4 simulateur sont inclus dans Jest : indexage/enroulé avec pause, reprise et fin normale ; arrêt de chacun ; G55/M30 avec retour G54 sans fausse perte. Les 167 tests du dossier simulateur passent dans cette même commande.

Traces locales : `output/axis-a-l4/logs/output-l4-jest-final.log`, `output/axis-a-l4/logs/output-l4-eslint-final.log`, `output/axis-a-l4-verify-ui-final2.log`. Mesures navigateur : `output/axis-a-l4-browser/measurements.json` ; captures `fr-wrapped.png` et `es-refused.png` dans le même dossier. Les traces de premières passes peuvent contenir les échecs corrigés ; seuls les fichiers « final » et les résultats ci-dessus décrivent la livraison.

## Non vérifié sans machine et essais réels § 10

Restent à réaliser par l’opérateur, dans l’ordre détaillé dans le protocole : **T5 au repos depuis 10 s**, puis seulement déclaration `holds:true` ; pas jusqu’à MPos A=−180 et nouveau « Zéro A ici » après la lecture de `$1=255` ; T9 A90/F360 chronométré (15 s nominales) ; indexage quatre faces mandrin vide/fraise en l’air ; vrai petit export Aspire enroulé relevé de 10 mm en Z ; enfin bois tendre.

Le couple réel, la tenue sous coupe, les pas perdus, la métrique d’avance du binaire, le volume balayé, la cadence réelle A/WCO, l’effet physique de `!`/reset, les bornes T7, la connexion série réelle et l’usage tactile de la tablette ne sont pas validés par ces tests. Aucun fichier Aspire enroulé réel n’a été fourni : le corpus L4 est synthétique. T4/T8 et les autres préalables non encore acquis restent ceux du protocole L2/L3.

## Après l'avis 17

28 novembre 2026, corrections dans l’arbre fourni à partir de `b0613de0`, sans commit ni accès à `.git`. Aucun contact machine ni réseau `192.168.x.x`. Les résultats ci-dessous remplacent les chiffres de vérification précédents pour cet état de l’arbre.

1. **Séparateurs internes.** Avec A configuré, l’analyse refuse les caractères de contrôle C0/C1 et U+2028/U+2029 sur le texte brut, avant retrait des commentaires et espaces, même dans un commentaire ou une ligne autrement vide. Un unique CR exactement final reste admis : les fichiers Windows CRLF et les octets historiques au vrai Sender sont conservés. Le cas `G0A90\rG21G90G94` est refusé à la préparation et à la confirmation du départ.
2. **Fraîcheur vérifiée à l’émission.** Départ et reprise exigent synchroniquement un rapport A complet âgé de **moins de 1 000 ms** (999 admis, 1 000 refusé). Une veille active expirée pose `aLost`, envoie `!`, vide la file feeder puis arrête le workflow avant de refuser l’envoi. La minuterie historique à 50 ms reste une protection supplémentaire, avec perte au-delà de 1 s. Les gardes couvrent les actions Touch et sockets, les six chemins série du vrai contrôleur, les reprises directes et les lignes Sender/feeder libérées par un `ok`. Les commandes de sécurité et demandes de statut restent accessibles. Le départ est revalidé après les événements configurés et avant `workflow.start`; le hook est retiré avec son enregistrement. La régression de reprise n’injecte plus de rapport avant la confirmation à 1 001 ms. Le banc du vrai contrôleur vérifie `!` avant son véritable événement `stop`, sans imposer lui-même l’arrêt.
3. **Écritures console normalisées.** Le helper commun utilise le même retrait des commentaires que l’envoi, retire les espaces et passe en majuscules avant la détection. Il couvre `$1 0 3=10`, `(note)$1=25`, `$RST`, `$N…=`, `$I=…` et les autres affectations `$…=`; `$J=` reste une commande de jog. Les chemins socket brut, `write`, `writeln`, `gcode` texte/tableau et macro sont observés. Au point d’émission, un observateur par flux assemble aussi les écritures brutes fragmentées, tient compte des caractères temps réel et du reset, et borne son tampon à 1 024 caractères avec invalidation prudente en cas de dépassement. Une bannière de reset externe vide aussi ce tampon : un ancien commentaire incomplet ne peut pas masquer l’écriture de la nouvelle session. Toute écriture détectée invalide les réglages A suivis, les unités et le repérage avant émission : nouvelle preuve et zéro seuls ne suffisent plus. Il faut relire `$$`, puis refaire le zéro A. Aucun changement d’`origin-a.js` n’est nécessaire.

### Contre-épreuves avant/après

Les tests utilisent le vrai parseur et le vrai service; les vérifications d’émission utilisent aussi le vrai contrôleur et Sender, avec transport en mémoire uniquement. Les attentes historiques n’ont pas été assouplies.

| Régression | Avant sa correction | Après correction |
|---|---|---|
| Séparateurs, fichier `axis-a-l4-separators.test.js` | 26 échecs, 18 réussites | **44/44**; **260/260** avec les suites programme et sender |
| Fraîcheur, pertes et vrai contrôleur/simulateur | 14 échecs, 70 réussites | **90/90** dans les deux suites finales, dont 75 pertes et 15 contrôleur/simulateur |
| Commande feeder restante après perte, test ajouté lors de la relecture | 1 échec, 13 tests non sélectionnés | Régression réussie, incluse dans les 15 tests contrôleur/simulateur |
| Console masquée, première matrice service | 11 échecs, 9 réussites | Régressions réussies dans la suite console finale |
| Écritures directes du contrôleur avant le hook série | 10 échecs, 42 réussites | Régressions réussies dans la suite console finale |
| Écritures fragmentées et tampon borné avant l’observateur | 7 échecs, 59 réussites | 66/66 à cette étape |
| Commentaire fragmenté puis reset externe avant une nouvelle écriture | 2 échecs, 66 réussites | **68/68** dans `axis-a-l4-console-writes.test.js` |

Les étapes rouges sont distinctes : leurs nombres ne s’additionnent pas comme des tests uniques. Le total de la suite large augmente de **133 tests** par rapport aux 3 210 du lot L4 initial.

### Vérification après correction

| Commande | Résultat |
|---|---|
| `npx.cmd jest src/server/services/touch src/server/services/cncengine src/server/api src/server/controllers grbl-simulator --coverage=false` | **98 suites, 3 343 tests réussis**, aucun échec; 89,405 s; sortie 0 |
| `node examples/cncjs-touch/verify-project.cjs` | **239/239 contrôles réussis**, sortie 0 |
| `node examples/cncjs-touch/test-axis-a-l2.cjs` | **81 contrôles réussis**, sortie 0 |
| `node examples/cncjs-touch/test-axis-a-l3.cjs` | **153 contrôles réussis**, banc cascade réussi, sortie 0 |
| `node examples/cncjs-touch/test-axis-a-l4.cjs` | **516 contrôles réussis**, sortie 0 |
| `npx.cmd eslint` sur les **8 fichiers `src/server` touchés** | **0 erreur, 1 avertissement préexistant** `dot-notation` sur `$13` dans `GrblController.js:769`; sortie 0 |

Les huit fichiers serveur sont `lib/grbl-setting-write.js`, `controllers/Grbl/GrblController.js`, `services/touch/{rotary-program,axis-a-program,job-service}.js` et `services/touch/__tests__/axis-a-l4-{separators,loss,console-writes}.test.js`. Le banc `grbl-simulator/__tests__/axis-a-l4-programs.test.js` est également complété.

Traces finales : `output/axis-a-l4-avis17/{jest-final,verify-project-final,eslint-final,l2,l3,l4}.log`. Preuves rouges/vertes : `output/axis-a-l4-avis17/separators-{before,after}.log`, `output/axis-a-l4/avis17/freshness-{red,queue-red,green}.log`, `output/axis-a-l4/logs/avis17-console-{red,controller-red,green,fragments-red,fragments-green,banner-red,banner-green}.log`. Le premier passage `verify-project.log` conserve deux échecs de chargement natif Node dus à une extension `.js` manquante dans les nouveaux imports, corrigée avant le passage final. Les limites matérielles et essais opérateur indiqués plus haut restent inchangés; aucun déploiement n’a eu lieu.

## Après l'avis 18

28 novembre 2026, correction dans l’arbre `feat/axe-A`, à partir de `2fe05826`, sans commit ni opération d’écriture Git. Aucun réseau `192.168.x.x`, aucun contact machine ni déploiement.

### Refus d’écriture et cohérence du Sender

Le listener Grbl traite maintenant explicitement `writeToSerial(...) === false` : arrêt du workflow, puis `sender.abort()`. Cette méthode invalide les émissions déjà en cours par un compteur de génération et rembobine le Sender. La boucle interrompue ne repart plus après le rembobinage réentrant ; `next()` retourne `false` sans modifier les temps de l’arrêt ni annoncer une fin de programme. Un `next()` réentrant ne réautorise pas le passage extérieur annulé. L’ordre historique de comptabilisation et des événements est conservé pour les écritures acceptées.

Après le refus et après un `ok` tardif : **`sent=0`, `received=0`, `queue=[]`, `dataLength=0`, `line=''`**, workflow `idle`, instantané Sender inchangé et aucun octet supplémentaire. Le gestionnaire Grbl d’un `ok` en état `idle` ne relance pas le Sender. Le refus reste sûr même si la garde ne fait que retourner `false`, sans arrêter elle-même le workflow.

### Sans activation A

L’enregistrement de la garde du service est désormais conditionné à `touch.axisA.enabled`. Les configurations initialement absente et `false` n’enregistrent **aucune garde** et conservent l’envoi XYZ, ses compteurs et sa file. Une activation ultérieure sur le même contrôleur installe la garde ; une désactivation sans programme A surveillé ni perte mémorisée la retire. Si une désactivation provoque une perte pendant un programme A, la garde est conservée pour maintenir la protection de l’avis 17. La destruction du service retire sa garde.

### Contre-épreuves avant/après

| Régression | Avant correction | Après correction |
|---|---|---|
| Rapport vieilli de 1 001 ms, puis `ok`, vrai service/contrôleur/Sender/parseur et simulateur | **1 échec, 14 réussites** : `sent=10`, `received=0`, 10 lignes fantômes, **116 octets**, `line='G1 A9 F360'`, même état après `ok` tardif | **15/15 tests réussis** ; les six chemins de refus contrôlent aussi compteurs, file, ligne en attente, instantané et absence de nouvelle écriture après `ok` tardif |
| Configuration A absente ou `false` | **2 échecs**, 38 tests non sélectionnés : une garde enregistrée | **2/2 cas réussis**, avec envoi XYZ, activation/désactivation ultérieure et retrait à la destruction ; inclus dans les **40 tests** de `axis-a-l4-sender.test.js` |
| Annulation pendant `data` après rembobinage, et `next()` réentrant après annulation pendant `start`, dans les deux protocoles | 4 nouveaux cas ciblés | **7/7 tests Sender**, dont les 4 nouveaux ; aucun événement `end` parasite |
| Garde refusant une ligne sans autre effet | Nouveau cas contrôleur | Arrêt, compteurs et file vidés, premier bloc accepté conservé dans la trace série ; `ok` tardif sans effet |

Les quatre suites ciblées ont réussi **142/142 tests**. Les attentes historiques n’ont pas été assouplies. **7 tests ont été ajoutés** et les six cas existants du simulateur ont été renforcés.

### Vérification finale

| Commande | Résultat |
|---|---|
| `npx.cmd jest src/server/services/touch src/server/services/cncengine src/server/api src/server/controllers src/server/lib grbl-simulator --coverage=false` | **103 suites, 3 402 tests réussis**, aucun échec, 0 snapshot ; sortie 0 |
| `node examples/cncjs-touch/verify-project.cjs` | **239/239 contrôles réussis** ; sortie 0 |
| `node examples/cncjs-touch/test-axis-a-l4.cjs` | **516 contrôles réussis**, FR/EN/ES ; sortie 0 |
| `npx.cmd eslint` sur les **6 fichiers `src/server` touchés** | **0 erreur, 1 avertissement préexistant** `dot-notation` sur `$13` dans `GrblController.js:775` ; sortie 0 |

Fichiers serveur : `lib/Sender.js`, `lib/__tests__/Sender.test.js`, `controllers/Grbl/GrblController.js`, `controllers/Grbl/__tests__/GrblController.test.js`, `services/touch/job-service.js` et `services/touch/__tests__/axis-a-l4-sender.test.js`. Le banc `grbl-simulator/__tests__/axis-a-l4-programs.test.js` et ce rapport sont également complétés.

Traces dans `output/axis-a-l4-avis18/` : `sender-before.log`, `sender-after.log`, `no-a-before.log`, `targeted-after.log`, puis `jest-final.log`, `verify-project-final.log`, `l4-final.log` et `eslint-final.log`. `jest-first-pass.log` conserve le premier passage complet réussi ; le passage final a été relancé après le dernier ajustement de désactivation. Les processus de vérification ont terminé naturellement. Les limites matérielles et essais opérateur décrits plus haut restent applicables.

## Après l'avis 19

28 novembre 2026, correction dans l’arbre `feat/axe-A`, à partir de `47357b4d`, sans commit ni opération d’écriture Git. Aucun réseau `192.168.x.x`, aucun contact machine ni déploiement.

### Invalidation conservatrice des commandes brutes

`grbl-setting-write.js` ne cherche plus à reproduire le nettoyage ou l’interprétation Grbl. Toute chaîne contenant `$` puis, plus loin, `=` est suspecte, quels que soient `/`, les commentaires simples ou imbriqués, `;`, la casse ou les séparateurs internes. Les commandes `$RST`, y compris avec espaces/commentaires intercalés, restent couvertes. Les faux positifs sont intentionnels : un commentaire contenant `$` puis `=` exige lui aussi une relecture des réglages et un nouveau zéro A. **Exception ajoutée ensuite (Claude, commit a11e7e35)** : une ligne de déplacement simple `$J=` (majuscules, chiffres, `.`, `+`, `-`, espaces) n’invalide rien, sinon chaque pas X Y Z ou A de Touch effaçait le zéro A ; un `$J=` avec commentaire, minuscules ou second `$` reste suspect. Avis 20 : aucun contournement trouvé (18 730 fragmentations éprouvées).

Le contrôleur inspecte les commandes `gcode` manuelles avant leur découpage et leur nettoyage par le Feeder ; les macros empruntent ce même chemin. La garde du service inspecte également chaque écriture série finale, donc `write`, `writeln` et les autres chemins d’émission. L’accumulateur de fragments n’est alimenté qu’à cette dernière étape. Il conserve son tampon borné, ses limites entre écritures et sa protection en cas de dépassement ; la chaîne entière est contrôlée avant tout traitement des retours à la ligne, resets ou octets temps réel. Ainsi `$\n=` et `$\x18=` dans une même écriture invalident également.

L’invalidation conserve le mécanisme existant : suppression des réglages A suivis et du repérage A ; une nouvelle preuve D2 et une tentative de zéro seules ne suffisent pas. Il faut relire `$$`, puis refaire « Zéro A ici ». Pendant un programme A surveillé, la perte reste verrouillée et demande l’arrêt. Les octets série historiques ne sont pas réécrits.

### Comportement historique sans garde

Quand aucune garde n’est enregistrée, `write()` retrouve son retour historique `undefined`, port ouvert comme fermé. Port fermé, `gcode:resume` reprend le workflow et libère le Sender ; `feeder:start` retire la retenue du Feeder et consomme sa première ligne, comme avant les changements A, sans écriture série. Avec une garde, le retour `false` conserve le refus et les états n’avancent pas. Un refus reste `false` même si la garde se retire pendant son exécution.

### Contre-épreuves

- Matrice console : **64 échecs et 67 réussites avant correction**, puis **131/131 tests réussis**. Elle couvre les deux chaînes de l’avis, `/`, commentaires imbriqués, `;`, minuscules, `$RST`, les séparateurs internes et fragments, via socket, `write`, `writeln`, `gcode`, tableau `gcode` et macro.
- Vrai service, contrôleur, Sender, parseur et simulateur en mémoire : **4 échecs avant correction**, chacun avec zéro et départ acceptés sans `$$`, pour `/$103=10` et `((note)$103=10;)` par `write` et `writeln`. Après correction : **19/19 tests réussis** sur la suite complète. Les quatre nouveaux cas vérifient l’invalidation avant émission, le refus du zéro et du départ sans `$$`, puis le refus après `$$` tant que le nouveau zéro A n’a pas été fait, enfin le départ accepté.
- Contrôleur Grbl : **86/86 tests réussis**, dont **6 nouveaux cas** couvrant le retour historique port ouvert, la reprise et le Feeder port fermé avec/sans garde, ainsi que le refus d’une garde qui se retire elle-même. Ce dernier cas a également été reproduit en échec avant correction.

### Vérification finale

| Commande | Résultat |
|---|---|
| `npx.cmd jest src/server/services/touch src/server/services/cncengine src/server/api src/server/controllers src/server/lib grbl-simulator --coverage=false` | **103 suites, 3 475 tests réussis**, aucun échec, 0 snapshot ; 95,311 s ; sortie 0 |
| `node examples/cncjs-touch/verify-project.cjs` | **239/239 contrôles réussis** ; sortie 0 |
| `node examples/cncjs-touch/test-axis-a-l4.cjs` | **516 contrôles réussis**, FR/EN/ES ; sortie 0 |
| `npx.cmd eslint` sur les **5 fichiers `src/server` touchés** | **0 erreur, 1 avertissement préexistant** `dot-notation` sur `$13` dans `GrblController.js:775` ; sortie 0 |

Fichiers serveur : `lib/grbl-setting-write.js`, `controllers/Grbl/GrblController.js`, `controllers/Grbl/__tests__/GrblController.test.js`, `services/touch/job-service.js` et `services/touch/__tests__/axis-a-l4-console-writes.test.js`. Le banc `grbl-simulator/__tests__/axis-a-l4-programs.test.js` et ce rapport sont également complétés. Le contrôle ESLint supplémentaire du fichier simulateur, hors périmètre serveur demandé, relève 18 erreurs de style préexistantes, aucune dans les lignes ajoutées ; aucun reformatage global n’a été effectué.

Traces dans `output/axis-a-l4-avis19/` : `console-before.log`, `console-after.log`, `console-simulator-before.log`, `console-simulator-after.log`, `jest-final.log`, `verify-project-final.log`, `l4-final.log` et `eslint-final.log`. `jest-first-pass.log` conserve le premier passage complet réussi (3 474 tests) ; le passage final inclut aussi le test de retrait de garde pendant un refus. Les processus de vérification ont terminé naturellement. Les limites matérielles et essais opérateur décrits plus haut restent applicables.

## Avant l’installation (avis 20 « à réaliser »)

Version de cache passée de `v2w` à `v2x` sur les 190 références (test-cache-version, verify-project 239/239). Après l’installation : recharger le kiosque et vérifier la luminosité.
