# Axe A : avis d'Astra n° 8, relecture des corrections du lot L1

Reçu le 28 novembre 2026. Porte sur le commit `8da1375c`. Texte recopié tel quel ; liens absolus remplacés par des chemins relatifs au dépôt.

Huitième avis limité à `d95d801a..8da1375c`. Aucun fichier modifié, aucun processus durable ni contact machine.

**Danger (bloque l'installation) : aucun identifié.**

**À corriger avant l'installation : aucun identifié.**

**Remarques :**

- **Première reproduction fermée** — [job-service.js:279](../../../../src/server/services/touch/job-service.js:279). Séquence rejouée : A=30, WCO=10, `Hold:0`, retrait du réglage sans rapport ni publication, arrêt, réactivation avant bannière. A reste `unknown`. Le contrôleur simulé reçoit exactement `0x18`, au même instant simulé. Une réponse `$13=0` tardive ne libère pas le verrou. **Correction : aucune.**

- **Deuxième reproduction fermée** — [job-service.js:264](../../../../src/server/services/touch/job-service.js:264). Désactivation connue par `change`, six secondes sans rapport ni publication, réactivation, puis A sans WCO : `mpos=30`, `wpos=null`, `wco=null`, `rested=false`. L’ancien décalage et l’ancien repos disparaissent. Cela couvre les changements effectivement observés par le configstore. **Correction : aucune.**

- **Abonnement maîtrisé** — [job-service.js:3122](../../../../src/server/services/touch/job-service.js:3122), [désabonnement:3108](../../../../src/server/services/touch/job-service.js:3108), [lecture protégée:207](../../../../src/server/services/touch/report-proof.js:207). Aucun nouveau chemin réaliste d’exception identifié avec le configstore réel. Vérification de **100 cycles création, lecture du réglage levant une exception, `change`, double destruction** : aucune exception propagée ni accumulation d’abonnés ; l’écouteur externe reste intact. Sans réglage, une activité privée existe bien — abonnement, lecture et effacement du suivi A — mais le rejeu confirme des états publics et écritures identiques. **Correction : aucune.**

- **Resets et invariants préservés** — [job-service.js:279](../../../../src/server/services/touch/job-service.js:279), [publication:1771](../../../../src/server/services/touch/job-service.js:1771), [report-proof.js:300](../../../../src/server/services/touch/report-proof.js:300). L’effacement reste une affectation mémoire ; le verrou agit uniquement sur la valeur publiée. Aucun ajout d’écriture carte, d’attente, de temporisation ou de condition aux resets. `readStatus` (:38), `createProof` (:86), les gardes et les sites d’écriture sont inchangés. **Correction : aucune.**

- **Formulation du rendu corrigée** — [PROTOCOLE-ESSAI.md:358](../../../../examples/cncjs-touch/design/refonte/PROTOCOLE-ESSAI.md:358). Le texte distingue désormais le contrôle CSS du rendu effectivement observé ; défilement, traductions et accès tactile au `title` restent explicitement non vérifiés. **Correction : aucune.**

Vérification exécutée en mémoire avec les assertions et l’horloge Jest, le vrai service et le vrai parseur : **142/142 cas réussis**. Les 63 cas L1 produisent bien **8 échecs sur les sources antérieures**, puis **63 réussites sur ce commit**. Aucun essai matériel ni validation visuelle supplémentaire revendiqué.

VERDICT : à réaliser