# Protocole d'essai réel de la refonte

Préparé le 16 novembre 2026, base `e5d43389` et corrections FINAL non commitées au moment de la rédaction. **Aucun essai de ce document n'a été effectué sur la CNC, la Surface ou la RT.** À conduire par l'opérateur, sur place, après les vérifications du pilote. Sources locales : `PLAN-CORRECTIONS.md` § 6, `FIRMWARE.md` § 5, faits de terrain du prompt et `SURETE.md`.

## 1. Préparer la livraison, machine déconnectée

1. Le pilote commite séparément les corrections et les documents, sur `feat/refonte-ui`, puis relance les deux suites imposées. Relever les hashes réellement installés. Ne pas réappliquer les anciens patches de S/P/L : leur historique est déjà dans la branche.
2. Avant toute copie sur la Surface, sauvegarder l'installation fonctionnelle, les fichiers compilés remplacés, les ressources Touch, `.cncrc`, les profils locaux du navigateur et la configuration du kiosque. Garder les originaux et la procédure de retour à cette version.
3. Construire un dossier d'installation cohérent : serveur **compilé par Babel**, page entière correspondante et `VERSION.json` régénéré après les commits. Ne pas copier du JavaScript serveur ES modules directement dans l'installation compilée.
4. Vérifier le chemin que lance réellement le service/PM2 sur la Surface. `package.json` du dépôt désigne `dist/cncjs/server-cli.js`, et `scripts/build-prod.sh` compile `src/server` vers `dist/cncjs/server`. Cela ne prouve pas le chemin de l'installation locale. Adapter uniquement la destination après l'avoir relevée ; aucun chemin `/home/...` n'est supposé ici.
5. Installer seulement lorsque le port est fermé, la machine immobile et l'énergie de coupe coupée. Le présent lot ne réalise ni connexion, ni installation, ni redémarrage distant.

### Liste exacte du serveur à recompiler

Inventaire obtenu avec `git diff --name-only 3049a0e4..HEAD -- src/server`, HEAD `e5d43389` : **52 chemins, dont 15 fichiers de production et 37 fichiers de tests/support de tests**. Les corrections FINAL modifient `job-service.js` et `system-command.js`, déjà dans ces 15 chemins. Les tests ne sont pas des modules à installer. Après les commits FINAL, refaire cette commande et comparer la liste ; tout nouveau module de production doit être ajouté avant installation.

| Source à compiler | Sortie dans le paquet du dépôt |
|---|---|
| `src/server/api/api.touch.js` | `dist/cncjs/server/api/api.touch.js` |
| `src/server/services/cncengine/CNCEngine.js` | `dist/cncjs/server/services/cncengine/CNCEngine.js` |
| `src/server/services/touch/backlight.js` | `dist/cncjs/server/services/touch/backlight.js` |
| `src/server/services/touch/block-probe.js` | `dist/cncjs/server/services/touch/block-probe.js` |
| `src/server/services/touch/control.js` | `dist/cncjs/server/services/touch/control.js` |
| `src/server/services/touch/halt.js` | `dist/cncjs/server/services/touch/halt.js` |
| `src/server/services/touch/index.js` | `dist/cncjs/server/services/touch/index.js` |
| `src/server/services/touch/job-load.js` | `dist/cncjs/server/services/touch/job-load.js` |
| `src/server/services/touch/job-service.js` | `dist/cncjs/server/services/touch/job-service.js` |
| `src/server/services/touch/motion.js` | `dist/cncjs/server/services/touch/motion.js` |
| `src/server/services/touch/plate-probe.js` | `dist/cncjs/server/services/touch/plate-probe.js` |
| `src/server/services/touch/probe-input.js` | `dist/cncjs/server/services/touch/probe-input.js` |
| `src/server/services/touch/program-check.js` | `dist/cncjs/server/services/touch/program-check.js` |
| `src/server/services/touch/system-command.js` | `dist/cncjs/server/services/touch/system-command.js` |
| `src/server/services/touch/work-offset.js` | `dist/cncjs/server/services/touch/work-offset.js` |

Depuis la racine, avec les dépendances **déjà installées**, la compilation ciblée du paquet peut se préparer ainsi en Bash, hors machine connectée. Les chemins sont issus du diff ; la commande s'arrête avant compilation si leur nombre diffère de l'inventaire attendu :

```bash
set -euo pipefail
mapfile -t touch_server_sources < <(git diff --name-only 3049a0e4..HEAD -- src/server |
  awk '/\.js$/ && !/\/__tests__\//')
test "${#touch_server_sources[@]}" -eq 15
for touch_source in "${touch_server_sources[@]}"; do
  touch_output="dist/cncjs/server/${touch_source#src/server/}"
  mkdir -p "$(dirname "$touch_output")"
  NODE_ENV=production ./node_modules/.bin/babel "$touch_source" \
    --config-file ./babel.config.js --out-file "$touch_output"
done
bash scripts/copy-touch-assets.sh dist/cncjs
```

Ce sont les options Babel et le répertoire de sortie du build du dépôt ; cette préparation ciblée suppose une base compilée complète compatible, pas un dossier vide. Pour une installation d'une autre base, construire le paquet complet par la procédure du projet. `copy-touch-assets.sh` copie tout le répertoire Touch et écrit les métadonnées ; `tablet-exclude.txt` reste l'autorité pour les fichiers exclus du paquet tablette. Ne jamais réintroduire leurs scripts dans `index.html`. Vérifier l'exclusion lors de la préparation du paquet propre à la tablette. Aucun de ces builds/installations n'a été exécuté par FINAL.

## 2. Feuille de relevé et arrêt de l'essai

Avant chaque phase, noter date, hashes serveur/page, URL, navigateur/version, profil CNC/laser, rendu Éco/Performance, énergie de broche/laser, fichier/empreinte, `$I`, `$$`, `$G`, `$#`, MPos/WPos/WCO et état de référence. Enregistrer les lignes série et leurs heures, `ok`/erreurs, rapports, journal et phrase affichée. Ne pas inclure jeton, mot de passe ni profil privé dans un rapport partagé.

L'opérateur reste devant la machine, avec accès immédiat à l'arrêt physique et table dégagée. Au premier mouvement inattendu, contact de fin de course, perte d'état ou doute : arrêter physiquement si nécessaire, couper l'énergie de coupe, consigner le cas et suspendre la phase. Un bouton Arrêter n'atteste jamais l'immobilité réelle. Après bannière, alarme ou reset, considérer la référence perdue et refaire la prise d'origine avant tout travail ; ne pas enchaîner les essais avec un simple déverrouillage.

## 3. Sans mouvement : interface, installation et lectures

| Étape | Manipulation | Résultat attendu / relevé |
|---|---|---|
| A1 — plan 1 | Lire l'URL réellement ouverte par le kiosque (`~/.xinitrc` ou configuration constatée), puis la valeur `touch.backlight.percent` de `.cncrc`. | URL en `localhost`/boucle locale pour D3. Ne pas diffuser le reste du fichier privé. Une URL Wi-Fi n'est pas locale pour D3. |
| A2 — plan 2 | Broche coupée, CNC déconnectée : ouvrir aussi la page sur le PC ; laisser sa veille se déclencher. Puis veille du kiosque et toucher. Répéter après rechargement du kiosque et redémarrage local de CNCjs avec panneau sombre. | Le PC n'éteint pas la Surface ; le kiosque se rallume au toucher et au chargement. Ne pas créer une seconde page locale qui éteint le panneau. Relever les limites D3 si le premier toucher atteint une cible. |
| A3 — plan 3 | Au repos, vérifier hash de page chargée et version installée dans Système ; Recharger. Essayer le raccourci de rechargement éveillé puis en veille. Le technicien compare `xdotool` avec/sans `--window` si utilisé par l'installation. | Un seul rechargement affiche la bonne version ; la veille ne consomme pas Ctrl/Alt/Meta/F5. Recharger est refusé dès que le repos du serveur n'est pas prouvé. |
| A4 — E-0, plan 4 | Enregistrer un démarrage USB/alimentation, sans commande de mouvement ; lire `$I`, puis la liste étendue `$S` ou `$+` seulement si reconnue. | Identifier les messages et réglages réellement présents. Une commande inconnue est consignée ; ne pas tenter d'écrire `$39` ni extrapoler son sens. |
| A5 — E-H, plan 5 | Depuis le téléphone de l'opérateur, constater seulement si le point d'accès de la carte est ouvert et son interface accessible, sans envoyer de commande. | Relever le canal qui contournerait le bail CNCjs. Pas de changement Wi-Fi implicite. |
| A6 — plan 6 | Carte immobile : redémarrer CNCjs au repos, puis dans une alarme déjà présente. Observer la relecture ; tester Relire. | Version/réglages reviennent par `$I` et `$$` ; aucune ligne de mouvement, pas besoin de déverrouiller pour lire. Respecter les trois tentatives bornées. |
| A7 — E-E repos, plan 7 | Enregistrer 60 rapports au repos. | Compter les intervalles WCO/Ov et mesurer leur délai ; un `ok` sans WCO explicite récent ne suffit jamais à prouver D2. |
| A8 — parcours/langues | Rejouer les écrans, dialogues et refus accessibles sans mouvement en FR/EN/ES, sombre/clair, texte normal/agrandi. Ouvrir puis fermer la 3D ; simuler son indisponibilité sur le banc PC. | Sous-titres d'opérations traduits, noms de fichiers/macros conservés, détails accessibles. Refus de départ visible avant « Tout est prêt ». 3D : message et Réessayer, aucune ouverture tardive après fermeture. |

## 4. Premiers mouvements, énergie de coupe débranchée

1. **B1 — E-C, plans 8/9 :** table dégagée, lancer la prise d'origine depuis Machine, case puis bouton d'effet. Observer l'ordre des axes et les rapports Home ; attendre l'arrêt réel. Lire MPos, `$#` et WCO. Répéter trois fois. Relever la convention, sans supposer que l'absence de Home peut apprendre X/Y.
2. **B2 — D2 :** lorsque le G54 stocké est non nul, observer la preuve automatique après homing. Si le WCO est incohérent : `$#`, autre repère, retour, `$G`, WCO explicite postérieur puis `proven`. Aucune ligne avec axe ni G10 de rechargement. Vérifier le refus de démarrer/palper/reprendre pendant l'attente ; si la preuve échoue, arrêter ici, ne pas contourner D2.
3. **B3 — pas/zéros :** depuis une position intérieure, commencer par un petit pas vers l'intérieur, vitesse lente, vérifier sens et distance. Tester zéro X ici et Autres zéros → origine machine X, sans déplacement. Après G10 L2, MPos est inchangée, WCO X vaut 0 et WPos X rejoint MPos X ; relire `$#`. Remettre ensuite un zéro de travail adapté au fichier d'essai et laisser D2 le prouver.
4. **B4 — D1, plan 15 :** charger le fichier de T2 sans le démarrer. Avec une origine connue, vérifier l'axe, le côté et le dépassement chiffré, et le refus du départ normal. Relever physiquement la pièce uniquement avec un montage convenable, refaire Z et vérifier le nouveau contrôle. **Ne pas tester la dérogation par un vrai dépassement** : la preuve logicielle du double geste et du journal existe, elle ne justifie pas une collision.
5. **B5 — diagnostic, plan 16 :** à l'arrêt, énergie coupée, tester le contact puis la libération. Si contact permanent, suivre l'assistant : écarter le bloc, débrancher la broche, retirer la pince. Modifier les branchements uniquement hors tension selon le matériel. Le témoin doit suivre les contacts réels ; les hypothèses de l'assistant ne sont pas une mesure électrique.
6. **B6 — plaque, plan 17 :** mesurer l'épaisseur ; vérifier qu'une recherche volontairement trop longue est refusée **avant toute écriture de palpage**. Choisir ensuite une petite recherche libre et bornée ; lancer les deux touches, observer retrait et zéro. Vérifier X/Y inchangés et D2 à nouveau prouvé. Retirer la plaque après immobilisation.
7. **B7 — arrêt plaque :** refaire un essai borné avec Arrêter dans la demi-seconde après confirmation, puis Pause lors d'un essai distinct. Vérifier arrêt réel, absence de ligne suivante, zéro annoncé incertain si nécessaire, verrou conservé jusqu'à confirmation de l'arrêt. Après reset/reboot, reprendre B1/B2. Sur le banc uniquement, préparer un ticket puis invalider D2 : l'exécution doit refuser sans G38.2 (régression FINAL), sans fabriquer cet entrelacement sur la vraie CNC.
8. **B8 — E-F, plan 18, avant XYZ :** valider séparément G38.3 sans contact dans une petite zone dégagée, à faible avance, cible bornée ; relever `[PRB:…:0]`, `ok`, état final et position. Tester ensuite le refus sur contact déjà établi. Une alarme suspend l'essai et impose B1/B2. Ne pas lancer XYZ avant d'avoir confirmé le comportement sans contact des liaisons.
9. **B9 — bloc :** cotes réellement mesurées, dessin correspondant au coin, fraise au-dessus du bloc dans la zone indiquée, test contact/libération. Commencer par Z seul ; vérifier les deux touches et le zéro. Passer à X puis Y seulement avec dégagement ; XYZ en dernier. Comparer les contacts, l'origine et `written` aux mesures, pas seulement au message de succès. Ne pas oublier de rebrancher la broche hors tension avant la phase de coupe.

Cadrage laser (le cadrage à vide de la CNC a son propre essai au § 8). Sur un laser réel, conserver les protections propres au laser et une émission matériellement empêchée pour cet essai : vérifier `M5` puis le contour, Arrêter/Pause et aucun redémarrage du contour. Le départ retardé par relecture de fichier, son annulation et la libération/reprise de main sont prouvés sur banc FINAL ; ne pas ralentir artificiellement le stockage d'une installation de production. Une RT à `$22=0` garde le départ autorisé par le serveur avec avertissement de course inconnue ; **ne pas mettre `$22=0` sur la CNC pour cet essai**.

## 5. Qualification du firmware, séparée de la séance normale

Ces essais peuvent perdre la référence ou provoquer une alarme. Le technicien doit pouvoir observer toutes les lignes, disposer d'un accès série exclusif et couper physiquement le mouvement. Arrêter CNCjs **machine immobile** avant un essai série exclusif, pour qu'aucune preuve D2 automatique ne modifie l'expérience. Ne pas affaiblir ou modifier les gardes de production. Si ces conditions ne sont pas réunies, laisser la question ouverte et conserver les refus/marges actuels.

| Essai | Exécution prudente | Critère et suite |
|---|---|---|
| E-1, plan 11 | À l'arrêt réel, position connue non nulle et énergie coupée : envoyer 0x18 seul. | Bannière, MPos et marque physique : reset ou redémarrage ? Dans tous les cas refaire B1/B2 avant les mouvements suivants. |
| E-D, plan 13 | Table entièrement dégagée : observer `$HX`, durée, ordre, Home/Pn. Ne pas en attendre un axe seul. | Confirmer le cycle complet observé le 14 novembre, et les rapports nécessaires à l'apprentissage. `$HY`/`$HZ` uniquement si une question précise le nécessite. |
| E-B, plan 10 | Après homing, avant tout rechargement D2, lire le repère et son décalage non nul. Définir **deux cibles possibles** (décalage exécuté nul ou stocké), leurs trajets depuis MPos et leurs dégagements. Employer un mouvement linéaire lent en mm, cible choisie sur place et avance bornée, jamais le `G0 X1` générique de la fiche. Relever MPos ; seulement ensuite autre repère/retour puis même comparaison. | Déterminer si seul le rapport WCO ment ou si le décalage exécuté est nul. Si les deux trajets ne sont pas petits et libres, ne rien envoyer : D2 couvre déjà les deux hypothèses. Refaire B1/B2 après l'expérience. |
| E-A, plan 12 | Après référence prouvée, approcher séparément chaque borne depuis l'intérieur, sans outil coupant. Relever les courses réelles avant de choisir les cibles : **408/396/130 mm observés, pas les exemples 400 mm de FIRMWARE**. Pas au plus 0,05 mm près de la limite, avance lente, une seule demande puis retour intérieur. Le support de `$J=G53 G90` et la nature de son refus sont à vérifier sur ce binaire, pas à supposer. | Relever les six bornes, `error:15` ou `ALARM:2`, perte de référence et distance physique aux contacts. Ne pas envoyer un tableau de cibles franchissant le capteur ; à la première alarme, suspendre et reprendre B1/B2. Ne pas réduire la marge de 0,5 mm sur la seule base du simulateur. |
| E-2, plan 19 | Seulement après qualification des bornes et du refus sans mouvement : une cible très légèrement hors course dans une direction mécaniquement dégagée. L'exemple `G53 G0 Z0.5` reste une expérience du firmware, **pas une commande sûre universelle**. Relever pendant 10 s ; si nécessaire, reset seulement après immobilisation/coupure. | Moment de l'alarme, redémarrage spontané ou après reset, MPos perdue. Puis `$X` ne doit pas suffire à Démarrer sur `$22=1`. Refaire B1/B2. |
| E-3, plan 20 | Déplacement lent court, entièrement dans une zone dégagée, énergie coupée ; 0x18 au milieu. Choisir distance et avance sur place, sans reprendre aveuglément le X20 de la fiche. | Arrêt réel, ALARM/bannière et position mesurée avant/après. Aucune confiance dans MPos 0 après l'incident. Refaire B1/B2. |
| E-E en mouvement | Lors d'un déplacement lent déjà validé, recueillir 60 rapports. | Cadence WCO/Ov réelle, délai maximal, comportement de Home et de D2. |
| E-G, plan 21 | Dernière phase moteur, table libre, montage et zone protégés : comparer les consignes S1000, S18000, S10000 puis correction au minimum, en conservant un moyen d'arrêt physique. | Relever FS, consigne et vitesse observée. Avec `$30=1000`, S18000 est saturé ; FS n'est pas un tachymètre. Toujours arrêter et constater l'arrêt avant de manipuler. Ne pas modifier `$30` dans cet essai. |

## 6. Séance complète puis petit usinage

Après réussite des phases précédentes, rebrancher les éléments hors tension, enlever bloc/plaque/pince, vérifier bridage, martyr, longueur de fraise et courses réelles. La fraise au plus bas du montage ne permet pas de conclure qu'une découpe de 20 mm est possible : contrôler le montage et le verdict du fichier avant toute coupe.

1. Rejouer P1 → P2 → P3/P5/P6 → P7 avec un **petit fichier connu et compatible**, d'abord en l'air, énergie de coupe empêchée. Vérifier les deux dessins, la profondeur et le sens des mouvements.
2. Vérifier Pause, arrêt stabilisé, Reprendre et Arrêter dans des essais distincts. Une plaque en pause de changement de fraise garde le même propriétaire et les mêmes confirmations. Après Arrêter/alarme : Machine, référence, D2, zéro pièce à vérifier/refaire, puis volet Reprendre à une ligne ; vérifier fichier, ligne et préambule, charger, contrôler et confirmer.
3. Seulement après cela, petit usinage sur chute, sous présence continue de l'opérateur. Observer broche/rapides, progression limitée à 99 % pendant le travail et fin réelle. Ne pas employer une dérogation de course pour cette validation.
4. Compter effectivement les touchers P1 à P10, erreurs et retours arrière. Conserver dimensions CSS, langue et taille du texte ; les comptes de conception ne sont pas les comptes mesurés.
5. RT/Chromium 106, lorsqu'elle sera disponible : tester séparément l'isolation `inert`, Pause/Arrêter sous dialogue, Éco sans ressource v2, et les parcours laser. L'ancien `refonte/A2/inert.html` n'est plus livré dans l'arbre courant : employer les scénarios durables du harnais et une copie de banc revue si nécessaire, **sans réintroduire de script exclu dans la page réelle**. Cela couvre le but du plan 22/Q-09, pas un déploiement RT implicite.

## 7. Décision après essais

Pour chaque étape, remplir : effectué/non effectué, résultat exact, attendu, preuve, anomalie, responsable et date. Un refus conservateur est consigné comme tel, sans dérogation automatique. Une phase non faite reste non vérifiée.

Après E-A/E-B, mettre à jour les hypothèses du profil LUNYEE, la marge et les conclusions de FIRMWARE/SURETE avec les mesures obtenues. La revue de sûreté finale, le harnais complet et la décision d'adopter l'installation appartiennent au pilote/opérateur ; les tests logiciels verts de FINAL ne valent ni essai physique ni approbation de coupe.

## F5 — Reconnexion automatique (à réaliser par l'opérateur)

Préparation : machine sans usinage, table dégagée, fraise en l'air, énergie de coupe empêchée et arrêt physique accessible. Vérifier l'URL locale du kiosque (`127.0.0.1` ou `localhost`) et le champ `local:true` de la réponse authentifiée `GET /api/touch-backlight`. Une URL réseau de la tablette n'est pas locale au sens D3.

1. Sans port mémorisé, ouvrir la page : aucune ouverture automatique. Connecter une fois manuellement et attendre le suivi de la machine. Dans Réglages → Machine et performances, vérifier « Reconnexion automatique », sa portée « Cette tablette » et l'état activé.
2. Fermer proprement le port au repos, puis recharger la page locale : une seule ouverture du port précédent, sans toucher Connecter. Relever l'éventuel redémarrage de la carte, l'alarme et la perte de référence ; aucun axe ni broche ne doit démarrer. Vérifier que prise d'origine et preuve du zéro restent exigées. Ne pas les confondre avec la réussite de la connexion.
3. Recharger alors que le port est déjà ouvert, puis depuis un PC distant : aucune réouverture ni redémarrage. Avec le PC ayant la main, constater l'absence d'ouverture automatique, y compris si un autre port est présenté. Un scénario de bail conservé après fermeture nécessite un banc : ne pas maintenir artificiellement une situation inconnue sur la machine.
4. Débrancher le port au repos, recharger puis le rebrancher après l'échec : aucune seconde tentative. Connecter reste possible manuellement. Présenter un autre adaptateur USB : il ne doit jamais remplacer automatiquement le port mémorisé.
5. Désactiver le réglage, fermer le port au repos, recharger : aucun `open`. Réactiver : aucun `open` immédiat ; l'option ne prend effet qu'au prochain chargement. Vérifier sa persistance après fermeture du navigateur et redémarrage de la tablette.
6. Vérifier le message d'échec et son bouton de connexion manuelle en FR/EN/ES, avec texte standard et agrandi. Contrôler le défilement et la cible du réglage à 1366 × 911 et 1366 × 768. Rejouer le harnais strict Réglages avant installation.

Parties serveur à reconstruire pour F5 : `src/server/lib/local-request.js`, `src/server/api/api.touch.js`, `src/server/services/touch/index.js`, `src/server/services/cncengine/CNCEngine.js`. Livrer ensemble serveur et page ; cette liste ne constitue pas une autorisation de déploiement. Aucun de ces essais physiques n'a été réalisé dans le lot F5.

## F10 — installation et rechargement automatique, sans clavier

Essai par l'opérateur après installation autorisée, sur Surface CNC puis RT laser.
F10 n'ajoute aucun mouvement : ne lancer aucun mouvement dans le seul but de
tester une mise à jour. Noter versions chargée/installée, URL, heure et résultat.

1. Garder la page ouverte avec son cache déjà utilisé. Machine réellement au repos,
   broche arrêtée ou CNC déconnectée. Installer une version différente par le
   parcours habituel, sans recharger à la main. En moins de 30 secondes plus les
   échanges serveur, attendre le bandeau puis dix secondes annoncées. Vérifier
   dans Plus/Réglages que la nouvelle version est chargée après une seule navigation.
   Refaire avec les fichiers séparés réellement livrés, sans supposer un bundle.
2. Refaire en touchant « Plus tard » avant la fin. Aucun rechargement pendant dix
   minutes ; le bandeau doit ensuite revenir lorsque tout est au repos. Vérifier
   les trois langues, texte agrandi, l'accès au bouton et Pause/Arrêter dégagés.
3. Pendant un compte à rebours, ouvrir un dialogue, commencer une saisie, choisir
   un port USB ou ouvrir le formulaire Wi-Fi : le délai doit disparaître. Fermer
   ou terminer l'action ; un nouveau délai entier doit précéder tout rechargement.
4. Installer pendant une séance d'essai déjà prévue par le protocole, avec une
   action en cours puis en pause : aucun rechargement. Ne jamais forcer le repos
   pour ce test. Après fin et broche arrêtée, le délai doit pouvoir commencer.
5. Au repos, redémarrer CNCjs par le parcours autorisé pendant que l'ancienne page
   reste ouverte. Vérifier retour du suivi/de la session, nouvelle version détectée,
   dix secondes entières et nouvelle version chargée sans clavier. Aucune ancienne
   confirmation, connexion USB ou action machine ne doit être rejouée.
6. Si le serveur reste injoignable ou la machine ne donne plus d'état récent,
   constater qu'aucun rechargement automatique n'enlève les commandes d'arrêt.
   Vérifier également qu'une autre machine occupée sur le même serveur bloque
   la navigation. Toute incertitude interrompt l'essai et reste consignée.

## 8. F1 — Cadrage à vide sur la CNC (ajouté le 17 novembre 2026)

Mouvement nouveau (`SURETE.md` § F1, conception `../fonctions/F1-CONCEPTION.md` § 12). À conduire seulement après les phases B1/B2 réussies (prise d'origine, D2 prouvé). Règles du § 2. **Phases A à C : broche débranchée de son alimentation.** Garder CNCjs classique ouvert sur le PC en observateur pour lire les lignes écrites et les réponses.

**Avant.** Relire `$$` et noter `$20`, `$110-$112`, `$120-$122`, `$130-$132`. Si `$20` ne vaut pas 1, le cadrage est refusé (« Les limites de course de la machine sont coupées ») : c'est voulu. Remettre `$20=1` est une décision de l'opérateur, hors de ce lot.

| Étape | Manipulation | Résultat attendu / relevé |
|---|---|---|
| F1-A1 | Carte connectée, sans prise d'origine, un fichier chargé. 4 · Contrôle. | « Cadrer à vide… » rayé, phrase « origine à prendre » et son remède. |
| F1-A2 | Prise d'origine ; regarder le bouton pendant la vérification du zéro pièce. | Rayé « La machine vérifie le zéro pièce… », puis plein. |
| F1-A3 | Poser un zéro pièce tel que le fichier dépasse en X. | Rayé, « Le fichier dépasse de N mm en X+… » ; N égal au dessin de Contrôle. Remettre un zéro correct. |
| F1-A4 | Prendre la main depuis le PC, puis la rendre. | Rayé sur la tablette tant que le PC a la main. |
| F1-B5 | **Table vide, pince sans fraise.** Petit fichier connu (≈ 100 × 50 mm), zéro pièce vers le milieu de la table, Z machine descendu à la main vers −60. | — |
| F1-B6 | « Cadrer à vide… » : lire le dialogue (dimensions, durée, Détails : lignes et hauteur sûre), cocher, « Lancer le cadrage ». Main sur l'arrêt physique. | Dialogue « Cadrer à vide », bouton d'engagement armé après la case. |
| F1-B7 | Observer. | Dans l'ordre : `M5` ; Z monte **seul** et s'arrête à Z machine −5,000 ; puis X/Y vers le premier coin ; quatre côtés ; retour au-dessus du départ ; Z n'a jamais baissé. Relever la position machine à chaque coin = coin + zéro pièce (0,05 mm). Chronométrer un côté : 100 mm ≈ 10 s. |
| F1-B8 | Après. | Repos, pas d'alarme ni de bannière, prise d'origine et zéro pièce toujours valides, « Cadrage terminé. La fraise est restée en haut. » |
| F1-B9 | Refaire juste après une prise d'origine (Z déjà en haut). | Aucune montée ; Z ne bouge pas. |
| F1-C10 | Depuis Z −60, **Arrêter pendant la montée**. | Arrêt net, X/Y immobiles, aucune bannière, référence gardée. Relancer : la montée repart de là. |
| F1-C11 | **Arrêter au milieu d'un grand côté.** | Temps et distance entre toucher et arrêt (attendu : quelques mm). Position gardée, pas d'alarme, aucun mouvement pendant une minute. |
| F1-C12 | Même essai avec **Pause**. | Comme C11 ; le cadrage ne reprend pas. |
| F1-C13 | Lancer depuis la page Touch du PC, puis **fermer l'onglet** pendant un côté ; recommencer en **prenant la main** depuis la tablette pendant un côté. | Arrêt dans les deux cas (« Cadrage arrêté avant la fin… »). |
| F1-C14 | Pendant un côté, « feed hold » dans CNCjs classique. | La fraise s'arrête et **ne repart pas**. |
| F1-C14b | Pendant un côté, puis **à l'arrêt entre deux côtés** (pendant la demi-seconde de repos), regarder 3 · Zéro pièce / les flèches sur la tablette, et tenter un pas **depuis la tablette qui a lancé le cadrage** (celle qui a la main : depuis un autre appareil, le refus de pilotage masquerait l'essai). | Flèches grisées « Déplacement en cours : attendez l'arrêt. » ; le pas est refusé « Cadrage en cours. » ; le cadrage continue à la même hauteur. |
| F1-C14c | Pendant un côté, charger un fichier depuis CNCjs classique (glisser un `.nc`). | Refusé (« Cadrage en cours sur la tablette… ») ; le cadrage continue. |
| F1-C15 | Facultatif, une seule fois : arrêt physique pendant un côté. | Tout s'arrête ; au retour reconnecter, relire, prise d'origine ; le cadrage ne reprend pas. |
| F1-D16 | Brider la planche, monter la fraise, zéro pièce habituel, broche **toujours débranchée**. Vérifier que rien sur la table n'est plus haut que la fraise relevée. | — |
| F1-D17 | Cadrer. | Aux quatre coins, l'axe de la fraise est au-dessus du coin attendu ; aucune bride sous le trajet (sinon la déplacer). |
| F1-D18 | Rebrancher la broche hors mouvement ; lancer l'usinage par le chemin normal. | Le programme part de la hauteur où le cadrage a laissé la fraise. |

Ne **pas** essayer : une cible hors course « pour voir », `$20=0`, un reset en mouvement, un redémarrage de CNCjs pendant un côté.

Les fenêtres trouvées par la relecture (rotation du flux, bannière, `jogCancel`, `autolevel:stop` ou porte `0x84` d'un client tiers, `$G` sans `FS`, réglages, repère ou décalage changés pendant le cadrage) sont prouvées sur banc et simulateur seulement (`../fonctions/F1-CORRECTIONS.md`) ; elles ne se provoquent pas à l'essai.

**Relevé à rendre** : fait / non fait par étape, lignes écrites, positions aux coins, temps d'un côté, temps et distance d'arrêt, toute surprise. Une étape non faite reste non vérifiée. Après l'essai, mettre à jour C7 et C8 de la conception et la limite F1 de `SURETE.md`.

## F4 — Rendre la main (essai réel, fraise en l'air, broche arrêtée)

1. Repos, la tablette a la main : « La main : ici » puis « Rendre la main ». Le bandeau passe à « La main : libre » ; le PC ou un téléphone prend la main **sans motif** ; la tablette devient observatrice (Pause et Arrêter restent actifs).
2. Même geste pendant un usinage en cours, puis en pause : le bouton est rayé avec sa phrase, la main reste à la tablette, rien ne bouge ; « Voir l'usinage » ouvre l'écran 5.
3. Un pas long et lent (X 50 mm à 100 mm/min) : pendant qu'il court, rendre la main ; le pas s'arrête net (Jog → Idle, `0x85` au journal) et rien ne repart seul.
4. Pendant un cadrage à vide (§ 8, table vide) : rendre la main l'arrête (« Cadrage arrêté : le pilotage a changé de main »), un seul arrêt, la fraise reste en haut.

## N1 — Analyse du fichier (essai réel, sans mouvement puis sur un usinage habituel)

Rien de cette fonction ne commande la machine : l'essai vérifie que les trois avertissements disent vrai sur vos fichiers. Détail : `../plaque/N1-RAPPORT.md`.

| # | Geste | Attendu |
|---|---|---|
| N1-1 | 2 · Fichier : toucher un fichier Vectric habituel. | À droite de la ligne du verdict, « Analyse du fichier… » (ou « ! 1 avertissement », ambre). Rien d'autre n'a bougé sur l'écran. |
| N1-2 | Ouvrir le volet. Lire « Le fichier descend à N mm sous le zéro Z. » | N est la profondeur de coupe que vous avez réglée dans Vectric (la même que « Profondeur sous le zéro » de l'écran). |
| N1-3 | Toucher « Épaisseur du brut », saisir l'épaisseur mesurée de la planche au pied à coulisse, Valider. | Détourage prévu traversant de 0,5 mm : « ! La fraise descend 0,5 mm sous le brut : elle touchera le martyr. » Poche non traversante : « ✓ Il reste N mm de matière sous la fraise. » Comparer N à votre dessin. |
| N1-4 | Toucher « Zéro Z sur le martyr », puis revenir à « Zéro Z sur le dessus du brut ». | La phrase change (« … dans le martyr ») puis revient. La ligne grise dit sur quelle hypothèse repose le calcul. |
| N1-5 | Fermer, toucher un autre fichier, rouvrir le volet ; puis revenir au premier. | L'autre fichier n'a pas d'épaisseur ; le premier a gardé la sienne. |
| N1-6 | « Fraises du fichier ». | Le numéro de fraise écrit par Vectric et sa ligne, ou « Le fichier n'indique pas sa fraise. » Noter ce que vos fichiers donnent vraiment (une photo du volet suffit) : c'est le point le moins vérifié. |
| N1-7 | « Montée en vitesse de la broche ». | Un temps en secondes, les deux lignes du fichier (démarrage de la broche, première descente), ou « non calculé ». Ouvrir le fichier sur le PC et vérifier que ces deux lignes sont les bonnes. |
| N1-8 | Charger le fichier, 4 · Contrôle. | Le même bouton à côté de « Détails du contrôle », avec le même nombre d'avertissements. « Démarrer l'usinage… » n'est ni rayé ni changé par un avertissement. |
| N1-9 | **Usinage habituel, fraise en l'air ou pièce d'essai** : au départ, chronométrer de la mise en route de la broche à l'instant où la fraise touche la matière. Écouter si la broche a atteint son régime avant. | Le temps mesuré est égal ou supérieur au temps affiché (le calcul ignore les accélérations et suppose les rapides à 100 % : avec des rapides ralentis, le temps réel est plus long). Si la broche n'est pas à son régime à la descente, c'est l'avertissement qui avait raison : ajouter une temporisation dans le post-processeur de Vectric et refaire N1-7. |
| N1-10 | Régler « Temps voulu » à la durée de montée réelle de votre broche (mesurée en N1-9), fermer, rouvrir. | La valeur est gardée ; l'avertissement suit ce seuil. |
| N1-11 | Recharger la page (ou redémarrer la tablette), rouvrir le volet du même fichier. | Épaisseur, choix du zéro Z et temps voulu sont revenus. |
| N1-12 | Sur la RT (laser), 2 · Fichier et 4 · Contrôle. | Aucun bouton « Analyse du fichier… » ; écrans inchangés. |

Ne pas essayer de « vérifier » un avertissement de profondeur en usinant : il se vérifie au pied à coulisse et sur le dessin.

**Relevé à rendre** : pour deux ou trois fichiers habituels, la profondeur affichée, ce que dit « Fraises du fichier », le temps de broche affiché et le temps chronométré, le temps de montée réel de la broche, et toute phrase fausse ou incomprise.

## N8 — Sauvegarde des réglages de la carte (sans mouvement, ajouté le 26 novembre 2026)

Rien ne bouge et rien n'est écrit dans la carte : cet essai peut se faire broche débranchée, à tout moment d'une séance au repos. Serveur à recompiler pour ce lot : `src/server/services/touch/settings-backup.js` (nouveau), `src/server/services/touch/index.js`, `src/server/api/api.touch.js`, `src/server/app.js`. Détails et limites : `../plaque/N8-RAPPORT.md`.

| # | Geste | Attendu |
|---|---|---|
| N8-1 | Machine connectée, « Réglages lus » sur 1 · Machine. Ouvrir Plus → Réglages → Machine et performances. | Carte « Sauvegarde des réglages de la carte », « Aucune sauvegarde pour l'instant. », la phrase « La restauration se fait à la main… ». Rien ne déborde. |
| N8-2 | « Sauvegarder maintenant ». | « Sauvegarde enregistrée : date · N réglages » ; une ligne dans la liste, marquée « Première sauvegarde, toujours gardée ». Noter N (à comparer au nombre de lignes de `$$` dans la console de CNCjs, hors `$N0` / `$N1`). |
| N8-3 | Sur le PC, par ssh ou le gestionnaire de fichiers : regarder `cncjs-touch-settings/` à côté du `.cncrc` du serveur. | Un fichier `reglages-…Z.json` lisible : date, firmware, `$n` avec les valeurs de la carte (`$130` = 408, `$131` = 396, `$132` = 130…). |
| N8-4 | « Comparer à la carte » sur cette ligne. | « Aucune différence : la carte a les mêmes réglages que cette sauvegarde. » La machine n'a rien reçu (console de CNCjs : aucune ligne nouvelle). |
| N8-5 | « Exporter ». | Un fichier du même nom proposé au téléchargement (dossier de téléchargement de la tablette). Si le kiosque ne télécharge pas : le noter, le fichier du serveur suffit. |
| N8-6 | **Avec l'opérateur présent**, au repos : dans la console de CNCjs du PC, changer un réglage sans effet au repos et le noter (par exemple la tolérance des arcs : lire `$12`, noter sa valeur, puis `$12=0.003`). Revenir à la carte, « Relire », puis « Comparer à la carte ». | Une ligne : « $12 · Tolérance des arcs », ancienne valeur → 0.003. Dans la carte et sur 1 · Machine : « 1 réglage de la machine a changé depuis la sauvegarde du … ». |
| N8-7 | Remettre la valeur d'origine dans la console de CNCjs, « Relire ». | La ligne de 1 · Machine disparaît ; « La carte a les mêmes réglages que la dernière sauvegarde. » |
| N8-8 | Pendant un usinage en l'air : ouvrir la carte. | « Relire » rayé (comme aujourd'hui) ; « Sauvegarder maintenant » reste possible et n'interrompt rien. |
| N8-9 | Débrancher l'USB de la carte, rouvrir la carte. | La liste reste lisible, « Exporter » marche, « Sauvegarder » et « Comparer » sont rayés avec « Machine non connectée… ». |
| N8-10 | Sur la RT (laser, v1 Éco), ouvrir la même carte. | Même carte, mêmes boutons ; rien de plus lent qu'avant sur les autres écrans. |

Ne **pas** essayer : restaurer une sauvegarde par un script ; changer `$20`–`$23`, `$100`–`$132` ou `$39` « pour voir » la comparaison (N8-6 prend un réglage sans effet sur les courses).

**Relevé à rendre** : N lu en N8-2, contenu du fichier, ce que fait « Exporter » en kiosque, toute différence annoncée à tort.

## N3 — Notification de fin, de pause et d'alarme (ajouté le 26 novembre 2026)

Aucune commande nouvelle : la page lit l'état déjà publié. Compte rendu : `../plaque/N3-RAPPORT.md`. À faire dans l'ordre ; s'arrêter à la première surprise et la noter.

| Étape | Geste | Attendu |
|---|---|---|
| N3-A1 | Sans machine. Plus → Réglages → Affichage, carte « Son des notifications ». Toucher « Essayer le son ». | Trois sons distincts : fin (trois notes montantes), pause (deux notes égales), alarme (deux tons alternés). La ligne dit « Trois sons : fin, pause, puis alarme. ». Noter si le son s'entend à trois mètres, broche et aspirateur arrêtés, puis en marche. |
| N3-A2 | Choisir Faible, Moyen, Fort, puis Coupé ; recharger la page. | Le choix est gardé. Sur Coupé, « Essayer le son » est grisé et la ligne dit « Son coupé : seul le message s'affiche. ». Remettre Fort. |
| N3-A3 | Recharger la page et ne rien toucher : lire la carte. Toucher l'écran une fois. | Avant le toucher : « Son en attente : touchez l'écran une fois… ». Après : « Son prêt. ». |
| N3-B1 | Page de simulation, sur le PC (`simulation.html`, jamais sur la tablette de la machine). Lancer un usinage fictif et s'éloigner à trois mètres. | Environ deux secondes après la fin : son de fin, bandeau vert « Usinage terminé » avec le nom du fichier, lisible de loin. Il reste jusqu'au toucher. Pause et Arrêter du haut restent visibles et touchables. |
| N3-B2 | Simulation : pendant un usinage fictif, toucher Pause sur la tablette. Puis refaire en déclenchant la pause autrement, sans toucher l'écran pendant trois secondes avant (si la simulation le permet). | Pause touchée sur cet écran : pas de bandeau (le bandeau du haut dit déjà « Pause »). Pause venue d'ailleurs : son de pause et bandeau orange « Pause ». Le bandeau part seul à la reprise. À la reprise elle-même : ni son ni bandeau de pause. |
| N3-B3 | Simulation : déclencher l'alarme fictive, si la page le propose. Puis déverrouiller sans toucher le bandeau. | Son d'alarme, bandeau rouge « Alarme N » avec sa cause. Il ne part **pas** seul, même après le déverrouillage ; un toucher le ferme. |
| N3-C1 | Machine réelle, connectée, au repos, **déjà en alarme ou travail terminé**, recharger la page. | Aucun bandeau, aucun son : rien d'ancien n'est rejoué. |
| N3-C2 | Machine réelle, fraise en l'air, broche débranchée. Charger un petit fichier qui contient une ligne `M0` au milieu, le lancer, s'éloigner. | À la ligne `M0` : son de pause, bandeau « Pause — Pause demandée par le fichier. ». Reprendre : le bandeau part. À la fin : son de fin et « Usinage terminé ». |
| N3-C3 | Même essai avec une ligne `M6` (changement de fraise) à la place de `M0`. | « Pause — Changement de fraise demandé par le fichier. » ; la carte d'Usinage reste utilisable sous le bandeau une fois celui-ci fermé. |
| N3-C4 | Pendant un usinage à vide, pause depuis CNCjs classique sur le PC (tablette non touchée depuis trois secondes). | Son de pause et bandeau « Pause — Usinage en pause. » sur la tablette. |
| N3-C5 | Ouvrir une confirmation (par exemple « Prise d'origine machine… ») et la laisser ouverte pendant qu'un événement arrive (pause depuis le PC, ou fin d'un fichier lancé depuis la tablette d'un autre poste). | Le son joue ; la confirmation reste au-dessus, sa case et ses boutons répondent ; le bandeau est visible derrière et se ferme après la confirmation. |
| N3-C7 | Fichier court chargé et lancé **depuis CNCjs classique sur le PC**, fraise en l'air. Une fois le laisser finir ; une fois l'arrêter depuis le PC dans les dernières secondes. | Arrêté depuis le PC : **jamais** « Usinage terminé ». Laissé finir : « Usinage terminé » peut venir ou manquer (noter lequel) ; le manque est connu, la fausse fin serait un défaut. |
| N3-C6 | Une alarme réelle n'est **pas** à provoquer. Si une alarme survient pendant les essais : noter si le son et le bandeau sont venus. | Bandeau rouge jusqu'au toucher ; « Remise en route » reste dans le bandeau du haut. |
| N3-D1 | Tablette du laser (RT), après sa mise à jour : A1 à A3, puis une gravure courte. | Mêmes sons ; « Gravure terminée ». Noter si le son de la RT est assez fort. |

**Relevé à rendre** : son entendu ou non à trois mètres pour chaque volume, lisibilité du bandeau à trois mètres (sombre et clair), tout bandeau venu sans raison ou resté absent, toute commande gênée par le bandeau.

## C1 — Position et broche lues dans le rapport lui-même (essai court, fraise en l'air, ajouté le 27 novembre 2026)

Correction de sûreté sans commande nouvelle. Compte rendu : `../plaque/C1-RAPPORT.md`. Depuis le kiosque de la Surface seulement, veille automatique coupée, table vide, fraise courte ou pince vide, main près de l'arrêt d'urgence. **Tout refus ou arrêt inexpliqué se note tel quel et arrête l'essai : on ne le contourne pas.** Quinze minutes environ.

| Étape | Geste | Attendu |
|---|---|---|
| C1-1 | Vérifier la version affichée par la tablette. | Celle qui contient C1. |
| C1-2 | Prise d'origine. Puis un pas X+ 10 mm, un pas Z+ 1 mm, un maintien continu Y+ de deux secondes. | Comme avant. Dans la seconde qui suit la prise d'origine ou une connexion, les flèches peuvent rester grisées un instant (« La machine n'a pas encore confirmé sa position. ») : le noter si cela dure plus d'une seconde. |
| C1-3 | Charger un petit programme connu, Z à mi-hauteur, « Cadrer à vide… ». | Montée, tour, retour, comme avant. Noter si la fraise marque à chaque coin un arrêt plus long qu'avant (attendu : une demi-seconde au plus). |
| C1-4 | Plus → Journal : ouvrir la ligne de ce cadrage (ou exporter le journal). | Champs `reports` : `noXyz` 0 et `noFs` 0. Champ `waits` : une durée en millisecondes par ligne après la première. **Recopier ces chiffres : c'est le résultat principal de l'essai.** |
| C1-5 | Rien près de la broche. Depuis le PC, console de CNCjs classique : `M3 S0`. Regarder et écouter la broche. Sur la tablette : « Cadrer à vide… », puis un pas de 10 mm, puis un pas de 0,1 mm. | Noter ce que fait la broche (elle peut tourner lentement). Cadrage et pas de 10 mm **refusés** : « La broche est commandée : arrêtez-la d'abord. », avec le bouton « Arrêter la broche ». Le pas de 0,1 mm reste permis. |
| C1-6 | Toucher « Arrêter la broche ». | Tout redevient permis en moins d'une seconde. |
| C1-7 | Zéro Z à la plaque : pince sur la plaque, fraise 20 mm au-dessus, alimentation de la broche coupée. | Comme avant. Noter la durée totale (attendu : une à deux secondes de plus qu'avant). |
| C1-8 | Programme d'essai sans matière qui contient un `M6` : à la pause, « Arrêter la broche », zéro Z à la plaque, puis « Reprendre… ». | Le palpage va au bout, la reprise reste permise. Si le palpage s'arrête avec « la broche est commandée, ou sa vitesse n'est plus rapportée » : noter l'heure, ne pas recommencer, arrêter le programme (Arrêter), et rendre le journal. |
| C1-9 | Pendant le palpage de C1-7 refait une fois : toucher « Arrêter le palpage » (bouton Pause) en cours de descente. | Arrêt immédiat ; la carte se réinitialise (alarme, puis prise d'origine à refaire) ; le zéro Z n'est pas réglé. |
| C1-10 | Refaire C1-7 ; pendant la descente, regarder l'écran 3 · Zéro pièce, puis toucher « Arrêter la broche » (sous « Arrêter le palpage »). | Le bouton est visible et lisible, rien ne déborde. Au toucher : arrêt du palpage, message « réinitialisation de la carte demandée », la carte passe en alarme ; prise d'origine à refaire. Aucun `M5` ne part. |

Ne **pas** essayer : débrancher l'USB pendant un mouvement, envoyer `M3` avec une vitesse, palper avec la broche alimentée.

**Ce que cet essai ne peut pas montrer** : un rapport sans position ou sans `FS:`, que la carte n'est pas connue pour émettre. Cette partie n'est prouvée qu'au banc.

**Relevé à rendre** : les chiffres de C1-4, ce que fait la broche sur `M3 S0`, les durées de C1-3 et C1-7 comparées à avant, tout refus ou arrêt non attendu avec son texte exact.

## L0 axe A — Programme qui commande un axe rotatif (sans mouvement, ajouté le 27 novembre 2026)

Rien de cette fonction ne commande la machine. **On ne lance pas le programme d'essai.** Détail : `../axe-a/L0-RAPPORT.md`.

**Avant l'essai** : la version de cache de la page (`v2v`) n'a pas changé avec ce lot. Après l'installation, faire le **rechargement forcé du kiosque** (ou le redémarrer) ; sinon la tablette garde l'ancienne page et L0-2 échoue sans que le lot soit en cause.

Fichier d'essai à déposer dans le dossier des programmes, nommé `essai-axe-a.nc` :

```
G21 G90 G94
G0 Z5
G0 X0 Y0
G1 Z-1 F100
G1 X10 F300
G0 Z5
G0 A90
M2
```

| # | Geste | Attendu |
|---|---|---|
| L0-1 | 2 · Fichier : charger un fichier habituel (sans axe A), puis 4 · Contrôle. | Écran comme avant : aucune phrase sur un axe rotatif. |
| L0-2 | Charger `essai-axe-a.nc`, puis 4 · Contrôle, **sans ouvrir « Détails du contrôle »**. | Dans la carte « Verdict », en ambre : « Ce programme fait tourner l'axe A : CNC Touch ne le contrôle pas encore. » La même phrase dans la barre du bas. Les lignes X, Y, Z du verdict sont celles d'un fichier ordinaire. |
| L0-3 | Ouvrir « Détails du contrôle ». | La phrase longue, avec la ligne (7). Fermer. |
| L0-4 | Toucher « Démarrer l'usinage… ». **Ne pas cocher, ne pas confirmer.** | La fenêtre de confirmation redit la phrase. Fermer la fenêtre sans confirmer. |
| L0-5 | 5 · Usinage, « Reprendre à une ligne… », choisir la ligne 5, « Vérifier ». | Refus : « Ce programme fait tourner l'axe A : reprenez-le depuis le début. » Rien n'est chargé. |
| L0-6 | Réglages : passer en anglais, puis en espagnol, refaire L0-2. | La phrase est traduite, rien ne déborde. Revenir au français. |
| L0-7 | Recharger un fichier habituel. | La phrase a disparu. |
| L0-8 | Dans `essai-axe-a.nc`, remplacer la ligne `G0 A90` par `$J=G91 A10 F100`, enregistrer, recharger, refaire L0-2 et L0-5. **Ne pas lancer.** | Même phrase à 4 · Contrôle, même refus de reprise. |

**Ce que cet essai ne montre pas** : rien sur l'axe A lui-même (aucun mouvement, aucune lecture de la carte). Voir `../axe-a/AXE-A-CONCEPTION.md` § 2 pour la suite.

**Relevé à rendre** : une photo de l'écran 4 · Contrôle en L0-2 et de la fenêtre en L0-4, tout texte coupé ou incompris.

## L1 axe A — Voir la position A (sans mouvement, ajouté le 27 novembre 2026)

Rien de cette fonction ne commande la machine : elle affiche la quatrième valeur des rapports de la carte. L'observation reste passive, réglage absent ou posé : aucune commande ni requête supplémentaire pour obtenir A ou `$13`. **Aucun mouvement dans cet essai.** Détail : `../axe-a/L1-RAPPORT.md`.

**Le réglage.** C'est le coordinateur qui le pose, sur accord de l'opérateur, dans le fichier `.cncrc` du serveur de la tablette, à côté de `motion` :

```json
"touch": {
  "motion": { "enabled": true },
  "axisA": { "enabled": true }
}
```

Le réglage est relu **à chaud, sans redémarrer le serveur**, dans les deux sens : poser `axisA.enabled: true` active le suivi ; retirer `axisA` le désactive. Après une interruption du suivi, de nouveaux rapports sont nécessaires : les anciennes valeurs ne servent pas à retrouver la position pièce.

À l'installation des fichiers du lot, faire un **rechargement forcé du kiosque** : la version de cache de la page (`v2v`) est inchangée. Ce rechargement installe le nouveau code de la page ; il n'est pas nécessaire à chaque changement du réglage.

| # | Geste | Attendu |
|---|---|---|
| L1-1 | **Avant** de poser le réglage : installer le lot, recharger de force, 5 · Usinage. | Écran comme avant : aucune ligne A. Vérifier les affichages et commandes habituels sans les actionner ; aucun mouvement dans cet essai. |
| L1-2 | Poser le réglage **sans redémarrer le serveur ni recharger la page**. Machine allumée, moteur A branché, au repos. 5 · Usinage. | Dans la carte « Travail », sous X, Y, Z : « A … ° · Machine A … ° · échelle non vérifiée », après de nouveaux rapports valides. Les nombres ne sont pas forcément zéro. L'aide de la ligne précise « Position rapportée par la carte ; orientation réelle du mandrin non vérifiée. » X, Y, Z sont à leur place. |
| L1-3 | Regarder la ligne pendant dix secondes. | Les valeurs restent affichées (pas de « A — » qui clignote). Si « A — » apparaît par moments : le noter, avec l'état de la machine. |
| L1-4 | Éteindre la carte (ou débrancher l'USB), attendre cinq secondes. | « A — » (et les valeurs X, Y, Z habituelles d'une machine absente). |
| L1-5 | Rallumer, reconnecter, **sans** prise d'origine. | La bannière invalide l'ancienne unité : attendre une **nouvelle lecture confirmant `$13=0`**, puis un nouveau rapport A et un nouveau WCO.A. Avant cela : « A — » ; la valeur pièce peut rester inconnue après le retour de la valeur machine. |
| L1-6 | Réglages : anglais, puis espagnol. | « scale not checked », « escala sin comprobar » ; l'aide de la ligne est traduite et précise l'origine carte et l'orientation réelle non vérifiée. Rien ne déborde. Revenir au français. |
| L1-7 | 3 · Zéro pièce, 4 · Contrôle. | Aucun bouton A, aucune flèche A : ces écrans sont inchangés. |
| L1-8 | Retirer `axisA` du réglage, attendre quelques rapports, puis le remettre, **sans redémarrer le serveur ni recharger la page**. | La ligne disparaît, puis revient. Le suivi repart sans ancien décalage ni ancien repos ; la valeur pièce attend un nouveau WCO.A. |

**Calcul hors navigateur — v2, 1366 × 911, texte normal.** La hauteur de la colonne est `911 − 72 − 16 − 32 − 52 − 76 = 663 px` : bandeau, réserve de `viewport-fit.js`, marge de l'écran, en-tête et pied de séance. Le budget conservateur de la carte « Travail » est `48 + (16 × 1,4 + 2) = 72,4 px` avec la ligne A, soit environ 24 px supplémentaires. L'aide est dans l'attribut natif `title` et ne crée pas de ligne supplémentaire.

Le socle de la colonne en travail et en pause est `112 + 72,4 + 240 + 100 + 3 × 12 = 560,4 px` (avancement, position, trois rangées de corrections avec leur padding, minimum du message et intervalles). En alarme, deux raisons d'une ligne dans les corrections portent ce budget à `629,2 px`. Les messages de pause, de palpage ou d'alarme peuvent être plus longs : ce calcul ne borne pas leur texte. Le CSS prévoit leur défilement dans la colonne ; leur accessibilité effective reste à vérifier.

La cascade est vérifiée par `test-axis-a-l1.cjs` sur le DOM de la page pour `Run`, `Hold` et `Alarm` : `responsive.css`, règle `body.ks-ui #screen-home .job-metrics`, gagne sur l'ancien `overflow:hidden` de `performance-v2.css` grâce à l'identifiant `#screen-home` et impose **`overflow:auto`**. La carte avec A est `height:auto; overflow:visible` et son conteneur ne rétrécit pas. Conclusion du contrôle CSS : aucune règle de rognage identifiée dans cette configuration ; rendu et défilement restent à vérifier. **Reste à vérifier dans un navigateur** : rectangles effectivement rendus, retours des traductions, grands textes et défilement tactile. **L'accès à l'aide en `title` n'est pas vérifié au toucher sur le kiosque.** Les bancs DOM/CSS ne mesurent pas ces points.

**Contexte de cette étape L1 du 27 novembre** : les mouvements étaient interdits avec `$103=800`, non qualifié. Le 28 novembre, l'opérateur a qualifié `$103=53.333` en 1/16 par un tour réel ; pour les nouveaux essais autorisés, suivre la section L2/L3 ci-dessous. Ne pas appliquer ces essais à une autre échelle.

**Ce que cet essai ne montre pas** : que la valeur affichée est bien l'angle du mandrin, ni qu'elle est en degrés. Deux rapports immobiles ne prouvent pas le maintien mécanique du mandrin ; une rotation manuelle peut ne pas être vue par la carte.

**Relevé à rendre** : une photo de 5 · Usinage en L1-2, ce qui s'est passé en L1-3 et L1-5, tout texte coupé.

## Axe A — L2 zéro pièce et L3 pas seulement (28 novembre 2026)

Compte rendu logiciel : `../axe-a/L2-L3-RAPPORT.md`. **Ces essais restent à réaliser par l'opérateur.** T1 à T3 ont qualifié `$103=53.333`, pilote en 1/16, un tour réel pour `A-360`. T4 (`$J=` A), T8 (zéro A) et T7 (bornes réelles) ne sont pas encore acquis.

Avant tout mouvement : mandrin vide, clé retirée, mors serrés à vide, aucun câble ni pince dans le volume balayé, broche arrêtée, outil dégagé, Z en haut et XY loin du mandrin, arrêt d'urgence accessible. Lors de la rédaction L2/L3, le mandrin était libre au repos (`$1=25`) ; **mise à jour du 28 novembre au soir : `$1=255` posé et relu, T5 encore à faire**, suivant la section L4 ci-dessous. Ces essais L2/L3 ne qualifient aucune coupe. Ne pas tourner le mandrin à la main pendant un mouvement ; la carte ne mesurerait pas forcément cette rotation.

À l'installation seulement, l'opérateur pose `touch.axisA.enabled: true` et `touch.axisA.qualified103: 53.333` dans `.cncrc`. `touch.axisA.holds` reste absent. Touch ne modifie aucun `$103`, `$113`, `$133`, `$1` ou `$20`. Après relecture, noter `$13=0`, `$103=53.333`, `$113=2000`, `$133=36000`, `$20=1`, ainsi que MPos/WPos/WCO A et le repère actif. Si un réglage diffère, suspendre l'essai.

### A-0 — témoin sans activation et démarrage serveur

1. Avant de poser le réglage A, refaire les gestes XYZ habituels à vide : petit pas, zéro XYZ, palpage connu et cadrage. Les nouvelles commandes A doivent être absentes ; « Zéro XYZ ici » doit rester XYZ.
2. Activer A à l'installation, puis redémarrer le serveur selon la procédure habituelle. Sans toucher « Relire », attendre les rapports : A doit apparaître sur 5 · Usinage et sous Z sur 3 · Zéro pièce. Si A reste « — », noter les réglages et rapports reçus ; ne pas déplacer.
3. Vérifier « Zéro A ici », A−/A+, choix 0,1 / 1 / 5 / 15 / 45 / 90° et phrase de volume balayé. Faire FR, EN, ES en 1366×911, perf-v2 : aucune commande masquée, aucun défilement supplémentaire. Relever toute coupure ou difficulté tactile.

### T4 — premier `$J=` A, puis pas depuis la tablette

1. Sur le PC, relever `Idle`, MPos A, `$G` et `$#`. MPos A et la cible doivent appartenir à `[-36000, 0]`. À MPos A=0, le premier mouvement doit être négatif.
2. L'opérateur envoie **une seule ligne** `$J=G91 G21 A-0.1 F60`. Attendre sa réponse et le retour Idle. Noter `ok` ou le code d'erreur, MPos A avant/après et le sens réel. Si refus ou déplacement inattendu : arrêter ici. Aucun essai de continu.
3. Si le résultat est conforme, ouvrir 3 · Zéro pièce, choisir **0,1°**, puis A− une fois. La ligne attendue utilise la vitesse serveur, normalement `$J=G91 G21 A-0.1 F720`. Attendre le repos avant chaque geste. Vérifier une baisse de 0,100 de MPos et WPos A, XYZ inchangés.
4. Faire A+ 0,1° une seule fois, seulement si la cible reste au plus 0 machine. Revenir à l'angle précédent. À la borne haute A=0, A+ doit être désactivé/refusé ; aucun ordre positif ne doit partir.
5. Choisir 1°, faire A− puis A+ dans les mêmes conditions. Les pas plus grands ne se testent qu'après ces résultats et inspection du volume balayé ; plusieurs pressions additionnent les angles.
6. Sélectionner le mode continu du pavé XYZ : les boutons A doivent toujours donner **un pas**. Un appui prolongé sur A ne doit pas démarrer un continu.
7. Pendant un pas à vide assez long pour être observé, essayer Arrêter une fois ; noter l'arrêt et les positions. Ne pas provoquer une alarme ni débrancher l'USB pour ce lot de pas. La perte de A et le chemin `0x85` sont testés logiciellement ; leur efficacité physique n'est pas déduite de ce test.

### T8 — « Zéro A ici » dans G54

1. Revenir Idle, broche arrêtée. Sélectionner G54 selon la procédure habituelle, puis relever les quatre coordonnées de G54 et G92 dans `$#`, les quatre WCO, MPos et WPos. **G92 A doit être présent et nul** ; s'il ne l'est pas, ne pas le modifier par G92 et arrêter l'essai.
2. Placer A à un angle machine négatif connu par un petit pas T4 validé, afin que le test de zéro soit observable. Relever l'angle mécanique au trait ; ne pas desserrer ni tourner manuellement le mandrin.
3. Sur 3 · Zéro pièce, toucher « Zéro A ici », lire G54 dans la confirmation, puis confirmer. La seule écriture d'origine attendue est `G10 L20 P1 A0`, entourée des lectures `$#`. **Aucun mouvement ne doit avoir lieu.**
4. Attendre « Zéro A réglé ». Vérifier WPos A=0 à 0,01° près, MPos A inchangée, WCO A=MPos A, G54 A relu=MPos A et X/Y/Z inchangés dans les positions et décalages. Conserver les lignes brutes, pas seulement une photo du zéro.
5. Si « Zéro A non confirmé… » apparaît, ne pas cliquer plusieurs fois et ne pas lancer de programme : le décalage peut avoir été écrit. Relever MPos, WPos, WCO, `$#` et `$G` pour diagnostic. Aucun retour en arrière automatique n'est attendu.
6. Si l'essai est réussi, faire A− 1° puis A+ 1° après les retours Idle. Le zéro pièce doit être retrouvé ; MPos reste dans la course. « Zéro XYZ ici » ne doit pas modifier A.
7. Au besoin, restaurer **par l'opérateur sur le PC** l'ancien G54 A relevé à l'étape 1 par `G10 L2 P1 A<ancienne valeur>`, A seul ; relire `$#` et WCO pour vérifier. Ne jamais effacer G92 pour restaurer cet essai.
8. Redémarrer le serveur : les valeurs A doivent réapparaître sans « Relire », mais le repérage angulaire de session n'est plus acquis. Après extinction/rallumage de la carte, ne pas prendre MPos A=0 pour une référence physique ; refaire les lectures et le zéro selon ce protocole. Une alarme ou perte de liaison impose aussi de refaire le repérage.

### Palpage et cadrage à angle constant

Après T4 et T8, garder A à son angle et refaire un palpage plaque puis bloc habituel, et un cadrage à vide. Vérifier A avant/après : inchangé. Si le logiciel signale une perte ou un mouvement A, conserver le message et interrompre l'essai. **Ne pas provoquer une rotation manuelle ni injecter un mouvement A pendant un palpage réel** pour tester la garde : les cas rotation pendant une ligne, retour et perte 4→3→4 sont exercés sur le banc logiciel.

**À rendre** : version Touch, réglages lus, photos FR/EN/ES de l'écran 3, réponses T4 et T8, quatre valeurs avant/après, différences XYZ éventuelles, comportement Arrêter et refus de borne. T7 reste distinct ; aucun parcours de 36000° pour le valider. Aucun programme A/L4 ni coupe avant T5 et les préalables de la section suivante.

## Axe A — L4, indexage et enroulé (28 novembre 2026)

Référence : `../axe-a/L4-CONCEPTION.md`, révision 4 consolidée, historique incluant l'avis 16. Résultats logiciels : `../axe-a/L4-RAPPORT.md`. **Les étapes qui suivent sont à réaliser par l'opérateur sur la machine ; les tests logiciels ne les valident pas.** Aucun changement de réglage carte n'est envoyé par Touch.

Faits fournis : `$103=53.333` qualifié, `$113=2000`, `$123=50`, `$133=36000`, `$20=1`, `$13=0`, `$1=255` posé et relu le 28 novembre. A n'a pas de capteur. La course machine `[-36000, 0]` reste une hypothèse conservatrice : **T7 n'est pas validé**. Ne pas chercher ses extrémités pour cet essai. `touch.axisA.holds` reste absent tant que T5 n'est pas réussi ; le refus de départ des programmes A est alors attendu.

### L4-0 — installation et témoin sans mouvement

1. Installer le lot selon la procédure habituelle, puis recharger le kiosque ; vérifier la nouvelle version de cache dans la page. Garder la sauvegarde de `.cncrc` et ses autres réglages. Cette section ne demande aucun réglage carte supplémentaire.
2. Conserver `touch.axisA.enabled: true` et `touch.axisA.qualified103: 53.333`, sans ajouter `holds`. Relire `$$`, `$G` et `$#` depuis le PC au repos. Relever les valeurs ci-dessus, le repère actif, MPos/WPos/WCO A, les quatre valeurs du repère et G92. G92 A doit être lu et nul ; suspendre l'essai si une valeur diffère, manque ou devient illisible.
3. Charger un fichier A synthétique court avec `G21 G90 G94 G1 A90 F360`, **sans confirmer de départ**. Le départ doit être refusé pour la tenue non déclarée (`ETOUCH_START_ROTARY_HOLD`) une fois les autres lectures et le contrôle du fichier disponibles. Aucun mouvement ne doit suivre. Ne pas utiliser de dérogation de course : les refus A ne sont pas dérogeables.
4. Charger un fichier XYZ habituel : les contrôles de course XYZ et leurs refus doivent rester habituels. Avec A configuré, les expressions CNCjs, B/C, `$…`, G28/G30 et les espaces à l'intérieur d'un mot sont toutefois refusés aussi dans un fichier XYZ ; un fichier Aspire ordinaire ne doit pas contenir ces constructions.

### T5 — tenue au repos, puis déclaration `holds`

1. Mandrin vide, mors serrés à vide, clé retirée, broche arrêtée et désalimentée, aucun programme chargé en exécution. Dégager outil, bridage et câbles. Vérifier Idle ; attendre **10 secondes sans mouvement** après le dernier pas A.
2. Au repos seulement, essayer doucement de tourner le mandrin à la main, sans outil ni rallonge et sans forcer. Il doit rester tenu. Retirer les mains avant toute commande. Noter « tenu » ou « libre », `$1` relu et l'heure. Une rotation manuelle peut ne pas être mesurée par la carte : l'ancien zéro est à refaire dans tous les cas après T5.
3. S'il est libre, s'il bouge ou si le résultat est douteux : arrêter le protocole, **laisser `holds` absent ou faux**, ne lancer aucun programme A. Ne pas essayer de compenser en modifiant une valeur carte depuis Touch.
4. Seulement si T5 réussit, l'opérateur sauvegarde puis modifie le fichier `.cncrc` du serveur de la tablette. Dans l'objet `touch.axisA` existant, conserver `enabled` et `qualified103`, puis ajouter `holds: true` :

```json
"axisA": {
  "enabled": true,
  "qualified103": 53.333,
  "holds": true
}
```

5. Vérifier que le fichier reste un JSON valide et conserver toutes ses autres clés. La configuration est relue à chaud ; ce changement invalide l'ancien repérage A. Relire les réglages au repos, dont `$1=255`, puis réaliser le **nouveau zéro** ci-dessous. T5 constate une tenue au repos ; il ne qualifie ni le couple de coupe ni l'absence de pas perdus.

### L4-1 — repérer A à −180° machine

1. T4 et T8 doivent avoir réussi. Garder mandrin vide, broche arrêtée, Z dégagé et XY hors du volume balayé. Avec les pas L3 déjà validés, amener **MPos A à −180°**, en contrôlant la valeur après chaque pas. Il s'agit de la position machine, pas de WPos. Ne pas mettre la machine à zéro par redémarrage ni tourner le mandrin à la main.
2. Vérifier au repos `$1=255`, `$13=0`, `$20=1`, `$103=53.333`, `$113=2000`, `$133=36000`, puis `$G` en G21/G94 dans le repère choisi (G54 pour les fichiers ci-dessous). Relire les décalages et G92 A nul. Attendre deux rapports A stables.
3. Toucher « Zéro A ici », vérifier le repère dans la confirmation et confirmer. Attendre **« Zéro A réglé »**. MPos A doit rester −180° ; WPos A doit être 0 à 0,01° près ; WCO A et le décalage G54 A relu doivent valoir −180°. X/Y/Z ne changent pas.
4. Si le zéro n'est pas confirmé, arrêter : le décalage a peut-être été écrit. Conserver les rapports bruts. Un redémarrage, une alarme, une perte A/liaison ou un changement de tenue/qualification/réglage suivi impose de refaire les lectures puis ce repérage avant tout nouveau départ.

### T9 — rotation A90 chronométrée

1. Préparer ce fichier exact, mandrin vide, fraise en l'air, dans le repère G54 vérifié ci-dessus :

```gcode
G21 G90 G94 G1 A90 F360
M30
```

2. À 4 · Contrôle, vérifier **Indexage**, plage pièce A=90°, cible machine A=−90° et course annoncée 0 à −36000°. Lire les deux avertissements : volume balayé non vérifié, vitesse sur la pièce non calculée. La durée estimée doit rester absente ; le suivi avance par lignes.
3. Ouvrir la confirmation : contrat, plage A, tenue et G54 doivent être visibles. Confirmer seulement si ces valeurs concordent. Chronométrer la rotation : **15 secondes nominales** pour 90° à F360, sans en déduire une vitesse sur la surface. Relever l'angle réel au repère mécanique, l'angle rapporté et la durée ; arrêter au premier écart inexpliqué.
4. Laisser finir normalement : aucun message « Axe A perdu… » ne doit apparaître. Ne pas reprendre à une ligne : ce chemin reste refusé pour tout programme A.

### L4-2 — indexage quatre faces, à vide

1. Revenir A pièce=0 par pas validés (MPos=−180°), sans toucher à l'origine. Recontrôler le dégagement sur un tour complet, mandrin vide. Préparer :

```gcode
G21 G90 G94 G54
G0 A0
G1 A-90 F360
G1 A-180
G1 A-270
M30
```

2. Vérifier **Indexage**, plage pièce −270 à 0°, plage machine −450 à −180°. Ces quatre positions représentent quatre faces ; aucun mouvement XYZ ni démarrage de broche n'est inclus dans ce fichier. Confirmer et observer les positions rapportées et les repères réels.
3. Pendant une rotation, demander Pause ; attendre le repos Hold. Noter le maintien de l'angle, puis Reprendre après vérification du dégagement. La reprise simple doit être possible sans nouveau zéro ; une reprise à une ligne doit rester refusée.
4. Sur un second passage, Pause, Reprendre puis Arrêter pendant une rotation. Noter le délai constaté, la position finale et le message. « Arrêt demandé » ne signifie pas immobilisation déjà confirmée. Après réinitialisation/alarme, refaire les préalables et le repérage avant la suite. Ne pas provoquer de perte USB ni d'alarme pour ce protocole.

### L4-3 — enroulé Aspire court, fraise en l'air

1. Obtenir un **vrai petit fichier Aspire en mode enroulé, Y enroulé en A**, sans arcs, sans changement de repère et sans Y après le premier A. Le fichier synthétique du banc ne remplace pas ce premier échantillon réel. Garder une copie de l'export original et relever le post-processeur et le diamètre configuré.
2. Préparer une version d'essai à vide dont le trajet est **relevé de 10 mm en Z**, puis contrôler toutes les cotes et la course machine. Ne pas déplacer le zéro Z au hasard : vérifier l'ensemble du parcours ainsi décalé, la course restante et le volume des mors, de la pièce et des câbles. Broche arrêtée pour l'essai à vide ; aucune coupe.
3. À 4 · Contrôle, vérifier **Enroulé**, les plages A pièce/machine et Y, le même repère prouvé, les deux avertissements permanents et l'absence de durée estimée. Le tracé doit annoncer « Aperçu sans la rotation A » ; il ne valide pas le volume balayé. La confirmation redit contrat, plage, tenue et repère.
4. Lancer un premier passage court ; tester Pause/Reprendre, puis sur un autre passage Arrêter. Le suivi affiche A et « Avance rapportée » sans unité. Ne pas interpréter ce nombre comme une vitesse à la surface de la pièce.
5. Répéter la lecture de Contrôle, d'un refus et de la confirmation en FR, EN, ES, résolution 1366×911, perf-v2 : textes lisibles, boutons accessibles, aucun nouveau défilement. Ne pas valider la fenêtre de départ pendant ces vérifications visuelles.

### L4-4 — premier essai en bois tendre et relevé

Après réussite des étapes précédentes seulement, l'opérateur choisit une petite pièce en bois tendre, un bridage adapté et des paramètres de coupe conservateurs. Vérifier toute la rotation de la pièce et des mors sans contact avec outil, bridage ou câbles, puis refaire le repérage si la pièce ou le mandrin a été déplacé. Observer le repère mécanique après chaque face/passe ; toute perte de pas, rotation du bridage ou tenue insuffisante arrête l'essai. La tenue sous effort n'est pas acquise par T5.

**Relevé à rendre** : version installée et cache ; copie des réglages lus ; résultat daté T5 et pose de `holds` ; preuve du nouveau zéro postérieur ; temps et angle T9 ; journaux et positions Pause/Reprendre/Arrêter ; photos Contrôle/confirmation FR/EN/ES ; export Aspire original, version d'essai à vide, post-processeur et diamètre ; observation du premier essai bois. Conserver tout refus avec ligne/motif exacts. Ne pas contourner une perte A par la seule restauration de l'affichage : `aLost` reste verrouillé jusqu'au départ suivant, après remise en état et nouveau repérage.

**Non validé par ce protocole logiciel** : couple réel, métrique d'avance du firmware, efficacité physique de `!`/reset, cadence réelle des rapports A/WCO, course réelle T7 et absence de collision. Ces résultats restent à établir sur la machine, séparément des bancs.
