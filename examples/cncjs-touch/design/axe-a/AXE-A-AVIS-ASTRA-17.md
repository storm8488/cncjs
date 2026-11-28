Revue de `906ad96b..b0613de0`, conception révision 4 et avis 13–16 compris. **Trois défauts bloquants reproduits en mémoire avec le vrai parseur et le vrai service.** Aucun fichier modifié, aucun réseau ni accès machine.

**Danger (bloque l’installation)**

1. **Un retour chariot interne permet un départ avec une mauvaise cible A.** `G0A90\rG21G90G94` (`\r` = octet 0D) est analysé comme un seul bloc, mais envoyé avec son séparateur. Avec G91 hérité, MPos A = −10 et WCO A = −180, préparation et départ sont acceptés : l’analyse annonce **−90°**, tandis que le premier bloc commande **+80° machine**. Refuser ce séparateur ou partager une segmentation exacte entre analyse et émission.  
   [rotary-program.js:71](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/rotary-program.js:71), [grbl-sent-line.js:13](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/lib/grbl-sent-line.js:13).

2. **Une reprise peut envoyer `~` après expiration du délai A.** En Hold, ticket préparé, minuteries exécutées jusqu’à 1 000 ms puis confirmation à **1 001 ms** sans nouveau rapport : reprise acceptée, `aLost=false`. La garde utilise une disponibilité de 2 500 ms et ne déclenche pas la supervision ; l’arrêt arrive au passage suivant. Un départ après 1 100 ms est également accepté. Vérifier synchroniquement la péremption avant toute émission.  
   [axis-a-program.js:39](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/axis-a-program.js:39), [axis-a-program.js:104](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/axis-a-program.js:104), [job-service.js:2812](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-service.js:2812).

3. **La normalisation des écritures console laisse survivre des réglages périmés.** `$1 0 3=10`, interprété `$103=10` par Grbl, échappe à la détection ; `(note)$1=25` aussi sur le chemin brut. L’invalidation D2 bloque provisoirement, mais après nouvelle preuve et zéro A, **préparation et départ sont acceptés sans relecture `$$`**, avec l’ancienne qualification/tenue. Normaliser ces écritures avant leur détection, sur tous les chemins.  
   [job-service.js:1179](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/job-service.js:1179), [origin-a.js:241](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/origin-a.js:241).

**À corriger avant l’installation**

- Ajouter les trois contre-épreuves aux tests. Le test de minuterie retardée injecte un rapport qui déclenche la perte **avant** d’essayer la reprise ; il masque donc la fenêtre constatée. Le banc impose aussi lui-même l’arrêt du workflow : cette assertion seule ne prouve pas le comportement du contrôleur réel.  
  [axis-a-l4-loss.test.js:29](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/__tests__/axis-a-l4-loss.test.js:29), [axis-a-l4-bench.js:34](/C:/Users/damou/Documents/claude/cncjs-wt/A/src/server/services/touch/__tests__/support/axis-a-l4-bench.js:34).

**Remarques**

- Sans A activé, le rejeu comparatif ancien/nouveau conserve commandes, instantanés et chronologie de fin, hors identifiant aléatoire.
- Les **516 contrôles de page FR/EN/ES passent**. Aucun défaut supplémentaire établi sur les contrats, refus et avertissements.
- Les pertes explicites examinées respectent l’ordre `!` puis arrêt et restent verrouillées après restauration. Cela ne ferme pas la fenêtre de reprise ci-dessus.

**VERDICT : à revoir**