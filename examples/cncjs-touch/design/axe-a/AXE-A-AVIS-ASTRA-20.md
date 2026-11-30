**Bloquant**

- **Aucun identifié** dans `906ad96b..HEAD` pour l’essai supervisé via Touch.
- **Avis 19 résolu** : `/$103=10`, `((note)$103=10;)` et variantes invalident avant émission ; nouvelle preuve et zéro seuls ne suffisent plus. [job-service.js:830](C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-service.js:830), [axis-a-l4-programs.test.js:140](C:/Users/damou/Documents/claude/cncjs-wt/A/grbl-simulator/__tests__/axis-a-l4-programs.test.js:140).
- **Port fermé sans A : historique rétabli**, retour `undefined` et transitions reprise/Feeder conservées. [GrblController.js:2024](C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/controllers/Grbl/GrblController.js:2024).

**À corriger avant l’installation**

- Rectifier le rapport : il affirme encore que `$J=` exige relecture et nouveau zéro. [L4-RAPPORT.md:167](C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-RAPPORT.md:167).
- Effectuer le changement coordonné de version du cache déjà prévu. [L4-RAPPORT.md:48](C:/Users/damou/Documents/claude/cncjs-wt/A/examples/cncjs-touch/design/axe-a/L4-RAPPORT.md:48).

**Remarques**

- **Exemption `$J=` : aucun contournement trouvé.** Son corps exclut tout second `$`, `=` ou commentaire ; l’accumulateur recontrôle le bloc complet après chaque fragment et aux séparateurs. **18 730 fragmentations éprouvées en mémoire**, aucune écriture persistante manquée. [grbl-setting-write.js:8](C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/lib/grbl-setting-write.js:8), [grbl-setting-write.js:29](C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/lib/grbl-setting-write.js:29).
- Dans Grbl standard, un `$J=` accepté ne peut pas écrire un réglage `$`. La regex peut accepter un jog invalide, que Grbl refuse. Le firmware particulier de la carte n’a pas été vérifié.
- **Tests pertinents, portée à préciser** : les tests unitaires couvrent prédicat et fragments ; les trois tests service prouvent conservation du zéro et départ sans `$$` supplémentaire. Ils appellent toutefois `socketCommand` directement : ils ne prouvent pas le trajet complet d’un jog Touch jusqu’au transport série. [grbl-setting-write.test.js:16](C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/lib/__tests__/grbl-setting-write.test.js:16), [axis-a-l4-console-writes.test.js:72](C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/__tests__/axis-a-l4-console-writes.test.js:72).
- **899 tests réussis, 11 suites**, deux tests écrivant des fichiers exclus. Caches neutralisés en mémoire ; aucun fichier modifié, aucun réseau. Les préalables matériels du protocole restent à réaliser.

**VERDICT : à réaliser**

