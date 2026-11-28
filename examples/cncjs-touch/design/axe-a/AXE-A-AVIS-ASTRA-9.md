# Axe A : avis d'Astra n° 9, cache de vérification de fichier

Reçu le 28 novembre 2026. Porte sur `d55c4714`. Texte recopié intégralement ; liens absolus remplacés par des chemins relatifs à ce document.

### Danger (bloque)

**Aucun danger bloquant introduit par ce commit identifié.**

Le cache reste privé à `checkFile` (`job-load.js:188–198`). **Il n’alimente aucune décision de chargement ou de départ** :

- `load` relit le fichier, recontrôle l’état puis construit sa propre analyse du programme effectivement chargé, y compris pour une reprise (`job-load.js:211–265`).
- Le départ utilise `j.analysis`, recalcule le contrôle avec l’état machine courant et revérifie l’empreinte et les gardes après l’accès disque (`job-service.js:1168–1184`, `2501–2515`, `2645–2669`).
- Dans l’interface, `fileCheck` sert à l’affichage du fichier choisi ; charger dépend de `canLoad`, démarrer de `m.programCheck` et `canStart` (`check-screen.js:31–76`).

### À corriger

1. **Traiter les analyses synchrones en priorité.** Le premier contrôle et chaque défaut de cache exécutent toujours `analyzeProgram` sur la boucle événementielle. `load` refait cette analyse, avec d’autres parcours du texte. Les cinq secondes mesurées restent donc possibles, face au seuil de silence de trois secondes. Je recommande un worker ou une analyse découpée, avec revérification des gardes après toute étape asynchrone.

   Autre chemin à inclure : au départ, `durationOf` peut relancer une analyse complète lorsque les vitesses maximales ou overrides ont changé depuis le chargement (`job-service.js:740`, `program-time.js:130–132`, `program-check.js:237`). C’est préexistant, mais particulièrement important à sortir du chemin synchrone.

2. **Réduire les invalidations inutiles.** La clé inclut tous les réglages et l’override de broche ; les dépendances temporelles actuelles sont `$110–$112`, `feed` et `rapid`. L’ordre des propriétés ou une représentation chaîne/nombre différente peuvent également provoquer un recalcul inutile. Une signature normalisée des dépendances réellement consommées serait préférable.

3. **Prévoir plusieurs fichiers ou écrans.** L’unique entrée est partagée par le loader. Deux écrans vérifiant alternativement deux gros fichiers ou profils peuvent s’évincer mutuellement et réamorcer les blocages. Si ce scénario est utilisé, prévoir un cache borné en mémoire, restant strictement séparé des décisions d’exécution.

4. **Ajouter des tests ciblés du cache.** Même contenu/profil → analyse réutilisée ; contenu ou profil pertinent modifié → recalcul ; état machine modifié → nouveau verdict malgré un cache chaud ; analyse non mutée ; chargement/reprise conservant leur analyse indépendante. Le commit n’ajoute aucun test.

### Remarques

- **Exactitude du contenu : correcte.** Chaque contrôle relit le fichier et recalcule le SHA-256 des octets effectivement lus avant de consulter le cache (`monitor/index.js:192–207`, `258–274`). L’analyse correspond au contenu lu et au contexte capturé pour cet appel. Cela ne garantit naturellement pas que le fichier restera inchangé après la lecture.

- **`timingContext` : sérialisable avec le producteur actuel.** Il contient de nouveaux objets composés de nombres finis, de chaînes et de `null` (`job-service.js:92–124`, `1919`). Aucun faux résultat par collision de sérialisation identifié. Sa représentation JSON n’est toutefois pas canonique : les variations évoquées plus haut causent des défauts de cache.

- **`checkProgram` ne mute pas l’analyse**, ni ses helpers `laserCheck` et `spinUpOf`. Certaines références imbriquées sont néanmoins partagées dans le résultat, notamment `tools` et des tableaux : invariant à protéger. `durationOf` mute bien `analysis.timing`, mais uniquement sur l’analyse indépendante du job chargé.

- **À chaque reconnexion**, lecture, SHA-256, décodage et recherche des directives restent effectués. Aucun autre parcours complet par `analyzeProgram` automatiquement déclenché par la simple reconnexion n’a été identifié ; les snapshots contrôlent l’analyse déjà chargée. `resumePlan` reste également lourd, mais relève d’une demande explicite.

- **Mémoire :** l’entrée conserve aussi le texte intégral via `timing.rebuild`, pas seulement un résumé. La rétention reste bornée à une entrée.

Correctif d’urgence acceptable pour interrompre la boucle lorsque la clé reste stable. Les mesures fournies sont cohérentes avec ce fonctionnement ; elles n’ont pas été reproduites ici. Relecture statique exclusivement sur `d55c4714`, sans exécution de tests, modification ni contact machine.

**VERDICT : à réaliser**

