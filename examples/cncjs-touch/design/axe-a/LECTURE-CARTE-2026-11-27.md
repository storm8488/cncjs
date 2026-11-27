# Axe A : lecture de la carte du 27 novembre 2026

Lecture seule, par le coordinateur, **moteur A branché**, machine au repos, non référencée. Aucun mouvement, aucun réglage écrit. C'est l'étape § 2.1 de `AXE-A-CONCEPTION.md`. Les adresses MAC du relevé brut ne sont pas recopiées.

Les lignes `<…>` et `[GC:…]` brutes ne sont pas rediffusées aux clients du serveur (filtrées) : pour ces deux réponses, ce qui suit est **l'état lu par le serveur CNCjs**, pas la ligne de la carte.

## Ce qui a été lu

### Identité (`$I`)

```
[VER:1.1f.20231030:]
[OPT:PHSW]
```

Le même binaire que le 13 novembre.

### Rapport d'état (`?`, état du serveur)

```
activeState Idle
mpos  x 0.000  y 0.000     z 0.000   a 0.000
wpos  x 0.000  y -128.000  z 98.300  a 0.000
wco   x 0.000  y 128.000   z -98.300 a 0.000
ov 100,100,100   feedrate 0   spindle 0   pinState ""
```

Quatre valeurs en position machine, en position pièce et en décalage.

### Décalages (`$#`)

```
[G54:0.000,128.000,-98.300,0.000]
[G55:0.000,0.000,0.000,0.000]
[G56:0.000,0.000,0.000,0.000]
[G57:0.000,0.000,0.000,0.000]
[G58:0.000,0.000,0.000,0.000]
[G59:0.000,0.000,0.000,0.000]
[G28:0.000,0.000,0.000,0.000]
[G30:0.000,0.000,0.000,0.000]
[G92:0.000,0.000,0.000,0.000]
[TLO:0.000]
[PRB:0.000,0.000,0.000,0.000:0]
```

### État modal (`$G`, état du serveur)

`G0 G54 G17 G21 G90 G94 M5 M9`.

### Réglages (`$$`), ceux qui comptent pour A

| Réglage | Valeur | Remarque |
|---|---|---|
| `$1` | 25 | Moteurs relâchés 25 ms après l'arrêt. |
| `$3` | 5 | Sens inversé sur X et Z (bits 0 et 2) ; bit 3 (A) libre. |
| `$10` | 1 | Rapports en position machine. |
| `$13` | 0 | Rapports en millimètres. |
| `$20` | 1 | Limites logicielles actives (elles valaient 0 le 13 novembre). |
| `$21` | 1 | Fins de course matérielles. |
| `$22` | 1 | Prise d'origine activée. |
| `$23` | 3 | Sens de prise d'origine : bits X et Y ; bit 3 (A) libre. |
| `$100`…`$102` | 800 | X, Y, Z. |
| **`$103`** | **800** | Sans libellé (comme `$104`, `$105`). |
| `$110`…`$112` | 4000, 4000, 800 | |
| **`$113`** | **2000** | Sans libellé. |
| `$120`…`$122` | 50 | |
| **`$123`** | **50** | Sans libellé. |
| `$130`…`$132` | 408, 396, 130 | (400, 400, 130 le 13 novembre.) |
| **`$133`** | **400** | Sans libellé. |

Les libellés entre parenthèses viennent de CNCjs, pas de la carte : leur absence pour `$103`…`$105` ne dit rien du firmware.

Non lus : `$+` / `$S` (réglages étendus, cycles de prise d'origine).

## Ce que cette lecture décide

| Fait | Conséquence |
|---|---|
| Quatre valeurs partout, `$13=0`, même binaire | **L1 (voir A) est réalisable** tel que conçu. |
| `$103=800` | **Échelle non qualifiée.** Kit : réduction 6:1, 0,3° par pas entier en sortie, donc 3,3333 pas entiers par degré ; attendu `$103` = 26,667 en 1/8 de pas, 53,333 en 1/16. Avec 800, un ordre de 1° ferait tourner de 30° (1/8) ou de 15° (1/16). T0 à T3 restent à faire ; aucun mouvement de plus de 0,1 unité avant. |
| `$20=1` et `$133=400`, bit 3 de `$23` libre | **Borne logicielle possible sur A** : d'après le code amont, A serait borné de −400 à 0 autour de son zéro machine. À éprouver dans les deux sens (T7) ; non confirmé pour ce binaire. |
| `$1=25` | **Mandrin probablement libre au repos.** À constater (T5) et à traiter avant toute coupe : sans tenue, aucun programme avec A (L4). |
| `$113=2000` | Plafond de vitesse lu pour le jog A (L3) ; avec l'échelle actuelle il vaudrait 80 à 170 tr/min au mandrin : à ne pas utiliser avant T2. |
| G92 nul, G54 A = 0 | Rien à annuler avant L2. |
| G28 et G30 nuls sur A | Un `G28` rappellerait A à 0 machine : raison du refus prévu en L4. |
| `$+` non lu | On ne sait toujours pas si `$H` entraîne A : inspection puis T6, mandrin vide. |
