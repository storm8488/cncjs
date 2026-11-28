# Axe A — Septième avis d’Astra

Deux défauts d’invalidation subsistent dans `d95d801a`. Relecture limitée au diff demandé, sans modification de fichier, processus durable ni contact machine.

**Danger (bloque l’installation)** : aucun nouveau chemin de commande ni affaiblissement des gardes identifié.

**À corriger avant l’installation**

1. **Un ancien A peut réapparaître pendant un reset demandé.**  
   [job-service.js:273](../../../../src/server/services/touch/job-service.js:273) conditionne l’effacement au réglage actif ; [report-proof.js:300](../../../../src/server/services/touch/report-proof.js:300) ne vérifie pas le verrou de reset à la publication.

   **Reproduction confirmée avec le vrai service et parseur :** A=30, WCO=10 ; rapport `Hold:0` ; réglage retiré sans rapport ni publication ; arrêt ; réglage remis avant toute bannière. L’état publié redevient `available`, machine=30, pièce=20. L’octet `0x18` est pourtant bien envoyé.

   **Correction proposée :** effacer A inconditionnellement dans `resetAsked`, indépendamment du réglage ; vérifier également le verrou à la publication. Ajouter cette séquence sans instantané intermédiaire au test existant.

2. **Retirer puis remettre le réglage ne garantit pas un état neuf.**  
   [job-service.js:424](../../../../src/server/services/touch/job-service.js:424) et [ligne 1668](../../../../src/server/services/touch/job-service.js:1668) n’observent la désactivation qu’au traitement d’un rapport ou d’un instantané. Le contrôle de continuité de [report-proof.js:257](../../../../src/server/services/touch/report-proof.js:257) ne détecte pas un silence de rapports.

   **Reproduction confirmée :** A=30, WCO=10 ; désactivation ; six secondes sans rapport ni publication ; réactivation ; nouveau rapport A sans WCO. Résultat : pièce=20, WCO=10 et `rested:true`. L’ancien décalage et l’ancien repos sont réutilisés.

   **Correction proposée :** invalider le suivi lorsque la désactivation est connue du gestionnaire de configuration, qui émet déjà `change` ([configstore/index.js:52](../../../../src/server/services/configstore/index.js:52)). Nettoyer l’abonnement à la destruction. Tester deux changements de configuration sans rapport ni publication entre eux.

**Remarques**

- **Reset et non-régression : conformes hors défaut d’affichage ci-dessus.** [job-service.js:268](../../../../src/server/services/touch/job-service.js:268) effectue uniquement des opérations mémoire ; la lecture du réglage est protégée contre les exceptions. Aucun mécanisme susceptible de bloquer le reset identifié dans l’implémentation réelle : aucun appel externe, attente ou écriture supplémentaire. **133/133 tests passent** : C1 73, arrêt 6, L1 46, reset 8, sans retouche des attentes existantes. Les deux contre-épreuves supplémentaires, injectées uniquement en mémoire, échouent comme décrit.

- **Provenance d’unité corrigée pour les autres transitions examinées.** [report-proof.js:255](../../../../src/server/services/touch/report-proof.js:255) rejette les valeurs sous unité inconnue ou pouces ; la bannière invalide également l’unité observée. Après `$13=0`, nouveau A exigé, puis WCO reçu dans ce rapport ou après. `readStatus`, `createProof` et les gardes examinées sont inchangés ; aucune nouvelle commande vers la carte. **Correction supplémentaire : aucune.**

- **Rejeu désormais probant dans le périmètre du banc.** [axis-a-l1.test.js:425](../../../../src/server/services/touch/__tests__/axis-a-l1.test.js:425) fournit `revision`, exige le refus pour état ancien sans écriture, puis vérifie un départ accepté. La normalisation conserve empreintes déterministes et temps simulés. `START` représente l’appel au contrôleur simulé, pas un streaming matériel. **Correction : aucune.**

- **Aide acceptable ; absence de rognage non démontrée visuellement.** [app.js:224](../../touch/app.js:224) distingue correctement position rapportée et orientation réelle. Le banc page FR/EN/ES passe. La cascade donnant `overflow:auto` et le budget CSS sont cohérents, mais ne prouvent pas les rectangles rendus. À [PROTOCOLE-ESSAI.md:358](../refonte/PROTOCOLE-ESSAI.md:358), remplacer « ne rogne donc pas » par « aucune règle de rognage identifiée dans cette configuration ; rendu et défilement restent à vérifier ». L’accès au `title` sur écran tactile reste également non vérifié.

VERDICT : à revoir
