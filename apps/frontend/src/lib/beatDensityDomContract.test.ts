/**
 *   npx tsx src/lib/beatDensityDomContract.test.ts
 *
 * `computeBeatFlexGrow` (solfaScore.ts) calcule UNE grille de flex-grow par
 * système, que `SolfaScore.tsx` doit ensuite appliquer À L'IDENTIQUE sur
 * `.solfa-beat-group`/`--meta` de CHAQUE rangée (nuances, notes, paroles
 * générales, paroles par voix) — c'est l'invariant même de ce fix (revue
 * ST2) : une colonne dense doit grandir pareil partout, sinon notes et
 * paroles se désalignent (cf. le commentaire de section dans solfaScore.ts).
 *
 * Rien dans le système de types ne relie ce calcul à ces 4 emplacements de
 * rendu : un futur ajout de rangée (ou une réécriture qui oublierait
 * `growAt`/`fontShrinkStartAt` sur l'une des 4) casserait l'alignement EN
 * SILENCE — aucun test de type ne s'en apercevrait. Comme
 * `playbackDomContract.test.ts`, ce n'est pas un test de rendu (le runner du
 * projet n'a pas de DOM) mais une lecture de la source qui attrape
 * exactement cette régression.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");
const solfa = readFileSync(join(SRC, "components/SolfaScore.tsx"), "utf8");

assert.ok(
  solfa.includes("computeBeatFlexGrow"),
  "SolfaScore.tsx doit utiliser computeBeatFlexGrow (solfaScore.ts)",
);

// Les 4 rangées density-aware : nuances, notes (hors triolet), paroles par
// voix, paroles générales — chacune applique growAt(mi, bi) à SON
// .solfa-beat-group/--meta. Le triolet (`.solfa-beat-group--triplet-pair`)
// est délibérément exclu (flex fixe séparé, cf. `voiceTriplets`) : ne pas
// faire grandir ce compte en corrigeant une régression future sur les
// triolets — ce serait le signe qu'ils ont, à tort, rejoint ce mécanisme.
const growAtCalls = solfa.match(/growAt\(mi, bi\)/g) ?? [];
assert.equal(
  growAtCalls.length,
  4,
  "growAt(mi, bi) doit être appelé exactement 4 fois (nuances, notes, paroles×2) — " +
    "si ce nombre a changé, vérifie qu'une nouvelle rangée n'a pas été oubliée (ou qu'un " +
    "triolet n'a pas été inclus par erreur)",
);

// Le rétrécissement de police (local à la cellule, pas de mirroring requis)
// doit recevoir le seuil contextuel (`fontShrinkStart`/`fontShrinkStartAt`),
// pas retomber silencieusement sur le seuil généreux par défaut partout —
// sinon le repli du point 3 de la revue ST2 (mesure uniformément dense) ne
// s'applique plus jamais.
const fontScaleCalls = solfa.match(/beatInputFontScale\([^)]*\)/g) ?? [];
assert.equal(fontScaleCalls.length, 3, "3 appels à beatInputFontScale (note + paroles×2)");
for (const call of fontScaleCalls) {
  assert.ok(
    /fontShrinkStart(At\(mi, bi\))?/.test(call),
    `${call} doit passer un seuil contextuel (fontShrinkStart / fontShrinkStartAt(mi, bi))`,
  );
}

console.log("beatDensityDomContract.test.ts: ok");
