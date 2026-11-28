**Bloquant**

- **L’invalidation des réglages console reste contournable.** `/$103=10` et `((note)$103=10;)` échappent au détecteur : le nettoyage CNCjs diffère de l’interprétation Grbl du `/` et des commentaires imbriqués. Reproduit en mémoire : `write`/`writeln` transmettent ces chaînes avec une qualification encore valide ; nouvelle preuve, zéro A puis départ sont acceptés **sans relecture `$$`**. Corriger le prétraitement des écritures brutes ou refuser ces ambiguïtés. [grbl-setting-write.js:7](C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/lib/grbl-setting-write.js:7), [job-service.js:1232](C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-service.js:1232).

**À corriger avant l’installation**

- Ajouter ces deux contre-épreuves aux tests console, jusqu’au refus du départ sans `$$`. Les matrices actuelles prouvent les espaces et commentaires simples, mais manquent ces variantes. [axis-a-l4-console-writes.test.js:30](C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/__tests__/axis-a-l4-console-writes.test.js:30).

**Remarques**

- **Retour chariot interne et fraîcheur : corrigés.** Contrôle du brut et vérification synchrone avant émission, indépendamment des minuteries. [rotary-program.js:78](C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/rotary-program.js:78), [axis-a-program.js:118](C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/axis-a-program.js:118), [job-service.js:815](C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-service.js:815).
- **Avis 18 : corrigé.** `abort()` interrompt l’émission réentrante et vide compteurs/file. Les tests vérifient l’état immédiatement après refus, puis après `ok` tardif, sans nettoyage intermédiaire. [Sender.js:392](C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/lib/Sender.js:392), [axis-a-l4-programs.test.js:248](C:/Users/damou/Documents/claude/cncjs-wt/A/grbl-simulator/__tests__/axis-a-l4-programs.test.js:248).
- **Sans A, port ouvert : aucun changement fonctionnel identifié.** Aucune garde enregistrée, donc aucun `abort()` déclenché par elle. Pause, reprise, arrêt, reset et interrogation passent toujours. **Nuance : port fermé**, `write()` retourne désormais `false` ; reprise et démarrage du Feeder n’avancent plus leur état. C’est cohérent, mais constitue un changement hors A. [GrblController.js:182](C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/controllers/Grbl/GrblController.js:182), [:1499](C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/controllers/Grbl/GrblController.js:1499), [:2015](C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/controllers/Grbl/GrblController.js:2015).
- **327 tests existants réussis** ; deux tests créant des fichiers écartés. Contre-épreuves supplémentaires exécutées uniquement en mémoire. Aucun fichier modifié, aucun réseau, aucune validation matérielle.

**VERDICT : à revoir**

