# Axe A — Sixième avis d’Astra

Relecture de `c4263093..ceb142c8`, sans modification, processus durable ni contact machine. **Un défaut de gestion des unités empêche mon accord en l’état.**

**Danger (bloque l’installation) :** aucun nouveau chemin de commande ni affaiblissement des gardes XYZ identifié.

**À corriger avant l’installation**

1. **Une ancienne valeur A peut devenir affichable sous la mauvaise unité.**  
   [report-proof.js:244](../../../../src/server/services/touch/report-proof.js:244) mémorise A et WCO sans leur unité ; [ligne 276](../../../../src/server/services/touch/report-proof.js:276) vérifie seulement `$13` **au moment de publier**.

   Reproduction avec le vrai parseur et le vrai service : `$13=1`, rapport A=1 et WCO.A=0,5 → inconnu. Lecture `$13=0`, **sans nouveau rapport** → disponible, machine=1, pièce=0,5. Puis rapport A=25,4 sans WCO → pièce=24,9 : l’ancien décalage en pouces est réutilisé. Pour un simple changement d’unité, le résultat attendu serait 12,7.

   **Correction proposée :** conserver une provenance d’unité propre au suivi A ; invalider position, décalage et repos lorsque cette provenance est inconnue ou change. Après confirmation de `$13=0`, attendre un nouveau rapport A, puis un nouveau WCO pour calculer l’autre repère. Ajouter les transitions `inconnu→0` et `1→0` aux tests. Aucune nouvelle commande ni modification des preuves XYZ n’est nécessaire.

**Remarques**

2. **Invariance sans réglage et indépendance des gardes confirmées.**  
   [report-proof.js:38](../../../../src/server/services/touch/report-proof.js:38) : `readStatus` et `createProof` sont intégralement inchangés. Les ajouts de [job-service.js:406](../../../../src/server/services/touch/job-service.js:406) n’alimentent aucune garde.

   Le rejeu indépendant **L0 contre L1** retrouve les mêmes huit écritures, huit instantanés et décisions pour chacune des trois variantes demandées. Les instantanés internes C1 restent identiques avec et sans suivi A. **105/105 tests L1+C1 passent**, puis **73/73 tests C1 passent également avec le réglage actif et A variable**, notamment palpage, zéro Z et départs. **Correction : aucune.**

3. **La preuve de l’auteur est réelle, mais insuffisante seule.**  
   [axis-a-l1.test.js:248](../../../../src/server/services/touch/__tests__/axis-a-l1.test.js:248) compare les variantes de HEAD entre elles. À la ligne 229, le départ omet `revision` : il échoue pour fichier changé **avant les gardes de départ**. La normalisation ligne 202 masque aussi les empreintes hexadécimales déterministes, contrairement à la portée annoncée.

   **Correction proposée :** normaliser uniquement les propriétés réellement aléatoires et les dates ; fournir `revision`, vérifier le refus attendu et ajouter un départ accepté. Les [empreintes du corpus:24](../../../../src/server/services/touch/__tests__/support/axis-a-l0-digest.js:24) prouvent l’analyse et la reprise, pas les gardes dynamiques. Les vérifications indépendantes ci-dessus permettent de conserver ce point en remarque.

4. **Lecture stricte et péremption correctes ; cycle de reset à préciser.**  
   [report-proof.js:224](../../../../src/server/services/touch/report-proof.js:224) respecte ligne brute, champ unique et quatrième valeur ; `A:` accessoires reste distinct. La séquence 4→3→4 remet correctement position et repos à zéro. WCO à trois valeurs ou abîmé rend le décalage inconnu ; avec MPos, la valeur pièce devient bien `null`, jamais zéro. La limite de 2,5 secondes fonctionne aussi côté page.

   [job-service.js:541](../../../../src/server/services/touch/job-service.js:541) efface A/WCO à la bannière, et la déconnexion reconnue supprime le suivi. Toutefois, les réglages survivent à la bannière dans [GrblRunner.js:205](../../../../src/server/controllers/Grbl/GrblRunner.js:205) : un nouveau rapport peut réutiliser l’ancien `$13`. Un reset demandé laisse également A affichable jusqu’à la bannière ou la péremption.

   **Correction proposée :** intégrer le changement de session à la provenance d’unité du point 1 ; expliciter, puis tester, l’invalidation dès qu’un reset est connu.

5. **L’affichage reste acceptable pour l’observation seule.**  
   [app.js:202](../../touch/app.js:202) réalise les trois états, filtre les valeurs non finies et n’ajoute aucune commande. Tests FR/EN/ES réussis ; disparition des nombres périmés vérifiée.

   « ° — échelle non vérifiée » respecte le compromis accepté pour L1. En revanche, **une rotation manuelle du mandrin peut laisser un nombre parfaitement frais mais physiquement faux** : la carte rapporte son compteur. La mention actuelle avertit sur l’échelle, pas sur cette perte de référence. **Amélioration non bloquante :** ajouter « Position rapportée par la carte ; orientation physique non vérifiée ». Ne pas interpréter `rested` comme une preuve de maintien mécanique.

6. **Écarts déclarés acceptables.**  
   [L1-RAPPORT.md:79](L1-RAPPORT.md:79) : A hors de `coordinates`, lecteur voisin et options du banc préservent correctement les interfaces existantes. L’absence d’extension du simulateur est acceptable pour L1 grâce au vrai parseur dans le banc. Les captures prouvent le rendu, pas la chaîne complète serveur→tablette ; cette limite est déclarée honnêtement. **Correction : aucune supplémentaire.**

VERDICT : à revoir