# Format d'échange sol-fa tonique (Moozika)

Ce document définit **le format texte** consommé par le parseur
`apps/omr-service/app/solfa`. C'est l'interface stable entre :

- l'**OCR** (à venir) qui lira une image/PDF de feuille sol-fa → produit ce texte ;
- la **saisie manuelle** (édition) ;
- le **parseur** qui transforme ce texte en MusicXML + modèle JSON.

> Garder cette frontière permet de brancher l'OCR (PDF/image scanné) sans
> toucher au parseur : l'OCR produit ce même texte (via des runs positionnés
> reconstruits par `app/pdf/layout`).

> **Théorie sous-jacente :** ce document définit la **syntaxe** ; la
> **sémantique musicale** (mouvable-do, valeurs de note, invariant de temps,
> mètre, anacrouse, harmonie, transposition) est dans `packages/shared-contracts/music-theory.md`.
> Les deux sont complémentaires.

## 1. Métadonnées (hors notation)

Passées séparément (paramètres d'API / CLI), car la sol-fa est *mouvable-do* :

| Champ | Défaut | Rôle |
| --- | --- | --- |
| `tonic` | `C` | Tonique déclarée par la feuille (« Doh = X »). Ex. `C`, `F`, `Bb`, `F#`. |
| `doh_octave` | `4` | Octave scientifique de la tonique (C4 = do central). |
| `clef` | `treble` | `treble` (sol) ou `bass` (fa). |

## 2. Hauteurs (syllabes)

Diatonique : `d r m f s l t` (doh ray me fah soh lah te).

Chromatismes (dialecte malgache : haussé en `-i`, baissé en `-a`) :

| Syllabe | Sens |
| --- | --- |
| `di` (`de`) | degré 1 haussé (do♯) |
| `ri` | degré 2 haussé (ré♯) **et** degré 3 baissé (mi♭) — voir note ci-dessous |
| `ra` | degré 2 baissé |
| `fi` (`fe`) | degré 4 haussé (fa♯) |
| `si` (`se`) / `sa` | degré 5 haussé / baissé |
| `li` / `la` | degré 6 haussé / baissé |
| `ta` | degré 7 baissé (si♭) |

Les formes Curwen classiques (`de`, `fe`, `se`) sont acceptées comme alias.

> **La syllabe « ma » n'existe pas** en sol-fa (décision produit) : elle n'est
> ni produite ni acceptée en entrée. Le 3e degré baissé (mi bémol) s'écrit et
> se lit `ri` — la même syllabe que le 2e degré haussé (ré dièse), car les
> deux hauteurs sont identiques en tempérament égal et le sol-fa note un degré
> chanté, pas une orthographe fixe. En **entrée**, le token `ri` ne résout
> toutefois que vers le 2e degré haussé (asymétrie assumée — cf.
> `music-theory.md` §4.3) : un aller-retour d'un mi bémol produit `ri`, qui se
> relit comme un ré dièse (même son, degré différent).

**Octave** (suffixe répétable) : `'` monte d'une octave, `,` **ou** `_` descend.
Ex. `d'` = doh à l'octave supérieure, `s,` = soh à l'octave inférieure.

> **Double rôle du `,`** (désambiguïsé par la position) :
> - **collé après une note** (`t,`, `s,`) → marque d'**octave grave** (une seule,
>   au plus 1 par syllabe : `d,,` = d **deux** octaves plus bas est une valeur
>   absurde interdite en composition, jamais produite) ;
> - **en séparateur** (non précédé d'une note : `,d`, `-.,d`) → **quart de temps**
>   (cf. §3).
>
> Sur une entrée OCR bruitée, `,,` (2+ virgules collées) = l'octave grave a été
> fusionnée avec un `,` de quart : on rétablit **octave grave (1 `,`) + silence**
> — `d,,d` → `d,.,d` (d grave, silence de quart, d) si `d,,.d` (d 2 octave plus bas demi-temps, d).

## 3. Rythme (hiérarchie de séparateurs)

```
partition := mesure ( '|' mesure )*
mesure    := temps ( (':' | '!') temps )*  -- ':' et '!' séparent les temps ;
                                            -- '!' marque la mi-mesure (1 temps = 1 noire)
temps     := demi  ( '.' demi )?           -- '.' = DEMI-temps : UN SEUL point par temps (2 demis)
demi      := cellule+                       -- 1 note = croche ; 2 notes JUXTAPOSÉES (ex. `mf`)
                                            --   = 2 double-croches ; un ',' EN TÊTE = silence de quart
cellule   := syllabe | '-' | '0' | (vide)
```

> **Convention SANS espace (double-croches juxtaposées) :** deux notes dans un
> demi-temps s'écrivent **collées** — `mf.mr` = 4 double-croches (jamais
> `m.f.m.r`, qui ferait 4 points = 2 temps dans une case de 1). On n'utilise
> **jamais** `,` pour séparer deux NOTES (`m,f` serait lu « m à l'octave grave » —
> cf. le double rôle du `,`). Le `,` ne sert qu'au **silence de quart** en tête de
> demi (`,d` = contre-temps) ou à l'**octave grave** collé à une note (`d,`).

> **Règle de durée (vaut aussi en solfège)** : `.` = **demi-temps**, `,` = **quart
> de temps**. Le total des notes et silences d'un **temps** fait toujours **exactement
> 1 temps** — ni plus, ni moins. S'il manque quelque chose, c'est qu'une note/un
> silence n'a pas été reconnu : on **remplace la position manquante par un silence**
> (le vide, corrigeable ensuite dans l'interface) plutôt que de fausser la durée ou
> l'octave d'une note voisine.

- `.` est un indicateur de demi-temps : **un seul point par temps** (2 demis maxi).
- deux notes dans un demi = **juxtaposées** (`mf` = 2 double-croches), pas de séparateur ; 4 double-croches = `mf.mr`.
- `,` n'est **jamais** un séparateur entre deux notes (collision avec l'octave grave `d,`) : il n'indique un **quart** que devant un **silence** (contre-temps, ex. `.,d` = silence-quart + d), ou marque l'**octave grave** collé à une note.
- `:` et `!` séparent les temps (`!` = milieu de mesure, ex. 4/4 : `b : b ! b : b`).
- `-` : **prolongation** (liaison) de la note précédente.
- temps **entièrement vide** : **silence**.
- cellule vide **en tête** (ex. `.m`) : **silence** (anacrouse croche + note).
- cellule vide **après une note** via `.` (ex. `m.`) : **prolongation** (comme `-`).
- cellule vide **après une tenue** via `.` (ex. `-.`) : **silence** (demi-temps tenu + demi-temps de silence).
- cellule vide **issue d'un `,`** (ex. `-.,d`) : **silence explicite** (un quart).
- `-.m` : demi-temps de **tenue** de la note précédente, puis `m`.
- Le nombre de temps de la **première mesure** fixe la signature (ex. 4 temps → 4/4).
  ⚠️ **Sauf anacrouse (mesure de levée).** Si la pièce commence par une levée, la
  première mesure est **volontairement incomplète** : cette heuristique se
  tromperait. Préférer alors le `<time>` déclaré, sinon la **mesure pleine la plus
  fréquente** (cf. `packages/shared-contracts/music-theory.md` §7.4, à fiabiliser).
- il faut toujours verifier que la valeur des temps dans chaque mesure correspond a celui du `time signature` 

### Exemples

| Notation | Signification |
| --- | --- |
| `d : r : m : f` | 4 noires : do ré mi fa (4/4) |
| `d.r : m` | 2 croches (do ré) + 1 noire (mi) (2/4) |
| `s : -` | soh tenu 2 temps (blanche) |
| `d : : m` | do, silence, mi |
| `.m : m.s` | (silence croche + m) puis (m + s croches) |
| `t, : d'` | te grave puis doh aigu |
| `d : -.` | do, puis **tenue croche + silence croche** |
| `d : -.d` | **do tenu 1 temps ½** (noire pointée) puis do croche |
| `d : -.,d` | do noire pointée + **silence d'un quart** (double-croche) + do |

CAS EXCEPTIONNELLE A FAIRE ATTENTION:
- un `,` est en même temps un indicateur de quart de temps et l'octave en dessous d'une note, donc il faut bien distinguer.
- pour les voix/piano graves, il existe mais rarement le `,,` qui indique 2 octave plus du note qu'il faut considerer aussi.

## 4. Triolets

Un triolet s'écrit **3 syllabes collées** dans une cellule de temps, sans
`.` ni `,` rythmique : ex. `drm`, `s,lt`, `d'r'm`.

| Portée | Notation | Sens |
| --- | --- | --- |
| 1 temps | `d : drm ! m : f` | 3 notes dans 1 temps (croches de triolet) |
| 2 temps | `drm : f ! s` (+ métadonnée `spanBeats=2`) | 3 notes sur 2 temps, **sans** `:` entre eux |

Les marques `triplets: [{startMeasure, startBeat, spanBeats}]` (0-based) sont
passées hors notation (API / modèle voix) pour les spans 2 temps. Le parseur
émet des `<time-modification>` MusicXML (3:2) et passe en `divisions=12`
quand un triolet est présent.

## 5. Limites de la v1

- Subdivisions hors triolet : **binaires** uniquement (croches, doubles-croches).
- Chaque voix est **monophonique** ; la polyphonie SATB est gérée en lisant
  **plusieurs voix** assemblées en parties MusicXML distinctes (cf. §7).
- Signature supposée **constante** sur toute la pièce (sauf marqueurs `(N/M)`).
- Tonalité **majeure** (le mode mineur viendra plus tard).

Ces cas non gérés lèvent une erreur de parsing explicite plutôt que de
produire une partition fausse.

## 6. Modèle JSON de sortie (résumé)

```jsonc
{
  "tonic": "C",
  "fifths": 0,                        // armure MusicXML
  "timeSignature": { "beats": 4, "beatType": 4 },
  "divisions": 4,                     // divisions par noire
  "clef": "treble",
  "measures": [
    { "number": 1, "notes": [
      { "isRest": false, "duration": 4, "type": "quarter", "dots": 0,
        "pitch": { "step": "C", "alter": 0, "octave": 4, "syllable": "d" },
        "tieStart": false, "tieStop": false }
    ]}
  ]
}
```

La sortie MusicXML (score-partwise 4.0) est directement lisible par
OpenSheetMusicDisplay et convertible en MIDI.

## 7. Lecture directe d'un PDF (module `app.pdf`)

Deux chemins, même sortie (notation §2–3 → MusicXML) :

### 6.1 PDF typographié (texte embarqué)

Pour les PDF **typographiés** (texte + polices, recueils générés par
ordinateur), le module décode le texte via les tables ToUnicode —
**aucune OCR** — et reconstruit la notation ci-dessus :

- l'en-tête donne la tonique (« Dô dia D »), la mesure (`4/4`) et le tempo (`= c.75`) ;
- les runs de sol-fa (police du corps) sont regroupés en lignes (voix) par
  proximité verticale ; les systèmes se succèdent verticalement ;
- **barre de mesure** : dans une voix, deux temps qui se suivent **sans**
  séparateur `:`/`!` (ou variante `;`) marquent une nouvelle mesure ;
- les voix d'un système (haut → bas) sont nommées **Soprano, Alto, Tenor, Bass**
  et assemblées en 4 parties MusicXML.

Validé sur `jesoa-tsy-mba-mandao.pdf` : titre, tonique D, 4/4, tempo 75,
4 voix × 26 mesures.

### 6.2 PDF scanné / image (OCR)

Si aucun texte n'est extractible (scan, photo, export image-only), le fallback
OCR s'active (`app/pdf/ocr.py`) :

1. rendu des pages (PyMuPDF, 300 dpi) ou décodage PNG/JPEG ;
2. prétraitement OpenCV (gris, débruitage, binarisation Otsu) ;
3. Tesseract → glyphes + boîtes englobantes → mêmes `Run` que l'extracteur ;
4. `layout.build_document` → notation canonique → parseur sol-fa.

Dépendances : `pymupdf`, `opencv-python-headless`, `pytesseract`, `Pillow`,
et le binaire système `tesseract-ocr` (installé dans l'image Docker).

### Porté et système
Ecriture et format d'une porté dans une système :
- une Système peut contenir une ou plusieurs voix avec ou sans instrument(s)
- une porté peut contenir jusqu'a 3 trois voix pour une solfège donc 3 ligne different pour sol-fa
- le nombre de porté dans une système n'est pas unique dans une partition, certain system peut avoir plus et d'autre moins, donc il faut que le parseur soit capable de lire ce difference,
- dans une sol-fa, un system peut ressembler a multiple systeme quand les voix a leur propre lyrics, donc il faut faire attention au solution adopté

exemple: 
ceci est un système a 4 voix, mais pas 3 système
d : r |m : l | s : - |  s : |
na ran' i Je ho vah
s, : - . s, s, | d t, . l, s, : f, s, . l, t, |d : t, | d : |
Mba hi saotra ny A naran' i Je ho vah
m . m : l, . r r | m r . d t, : l, t, . d r | m : r . f | m : |
l, s, . f, m, : r, . s, | d : f, | s, : - | d / d, : |
saotra ny A na ran' i Je ho vah

