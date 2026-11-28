Revue de `906ad96b..2fe05826`, en lecture seule, sans réseau ni accès machine. **Un défaut reste à corriger avant installation.**

**Danger (bloque l’installation)**

Les trois dangers de l’avis 17 sont fermés sur les contre-épreuves reproduites :

- Retour chariot interne refusé à la préparation et au départ : [rotary-program.js:78](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/rotary-program.js:78).
- Rapport périmé : départ refusé ; reprise à 1 001 ms sans minuterie refusée, avec perte mémorisée : [axis-a-program.js:118](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/axis-a-program.js:118).
- `$1 0 3=10` et `(note)$1=25` imposent désormais une nouvelle lecture des réglages puis un nouveau zéro A : [job-service.js:1219](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-service.js:1219).

Aucun nouveau départ dangereux reproduit.

**À corriger avant l’installation**

1. **Une écriture refusée laisse le Sender incohérent.** Reproduit avec vrais service, contrôleur, Sender et parseur : rapport vieilli de 1 001 ms, puis réception d’un `ok`. Seul `!` est émis et le workflow s’arrête, mais le Sender termine avec **`sent=10`, `received=0`, dix lignes fantômes, 116 octets comptabilisés**. L’arrêt rembobine le Sender pendant son émission ; sa boucle continue ensuite. Le retour `false` est ignoré. Un `ok` tardif ne purge pas cet état. Aucun mouvement supplémentaire constaté, mais le point 8 est violé.  
   [GrblController.js:512](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/controllers/Grbl/GrblController.js:512), [Sender.js:165](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/lib/Sender.js:165).

2. **Le test correspondant manque précisément cette conséquence.** Il vérifie les octets, `idle` et `aLost`, sans vérifier les compteurs ni la file du Sender. Ajouter leur cohérence après refus, puis après `ok` tardif.  
   [axis-a-l4-programs.test.js:244](/C:/Users/damou/Documents/claude/cncjs-wt/A/grbl-simulator/__tests__/axis-a-l4-programs.test.js:244).

**Remarques**

- `!`, `0x18`, `0x85`, `?` passent malgré une veille expirée ; `~` passe lors d’une reprise légitime. Ordre observé : `!` puis arrêt.
- Marges A, WCO modifié, position initiale hors course et G0 sans A : contre-épreuves conformes. Sans `holds`, départ refusé.
- Sans A activé, rejeu ancien/nouveau conforme : commandes, instantanés et annonce à `sender.end` avant `workflow.stop`.
- **516 contrôles de page FR/EN/ES passent.** Aucun défaut supplémentaire établi.

**VERDICT : à revoir**

