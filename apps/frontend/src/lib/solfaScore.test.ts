/**
 * Checks purs — exécuter :
 *   node --experimental-strip-types src/lib/solfaScore.test.ts
 */
import assert from "node:assert/strict";
import {
  beatCellFlexGrow,
  beatInputFontScale,
  buildSolfaSystems,
  computeBeatFlexGrow,
  formatMeasureBeats,
  measuresPerSystemFor,
} from "./solfaScore";
import type { ScoreResult, TripletMark, VoiceModel } from "./types";

const emptyModel: VoiceModel = {
  tonic: "Gb",
  fifths: -6,
  timeSignature: { beats: 4, beatType: 4 },
  divisions: 4,
  clef: "treble",
  tempo: null,
  partName: "S",
  measures: [],
};

const result: ScoreResult = {
  header: {
    title: "Hitahy anao anie ny Tompo",
    tonic: "Gb",
    timeSignature: { beats: 4, beatType: 4 },
    tempo: null,
  },
  voices: [
    {
      name: "Soprano",
      notation: ": : : | : : : .m | m : -.m : m.m : r.m | r : d : - : -.d | m : m : - : m.r",
      model: emptyModel,
    },
    {
      name: "Alto",
      notation: ": : : | : : : | : : : | : : : | : : :",
      model: { ...emptyModel, partName: "A" },
    },
  ],
  musicxml: "",
};

const systems = buildSolfaSystems(result, 4);
assert.equal(systems.length, 2);
assert.equal(systems[0].startNumber, 1);
assert.equal(systems[0].voices.length, 1, "intro : soprano seul");
assert.equal(systems[1].startNumber, 5);
assert.equal(systems[1].voices.length, 1, "alto encore silencieux");

// Dès qu'Alto chante, on le garde même sur un système de silences.
const withEntry: ScoreResult = {
  ...result,
  voices: [
    result.voices[0],
    {
      name: "Alto",
      notation:
        ": : : | : : : | : : : | : : : | m : m : m : m | : : : | : : : | : : :",
      model: { ...emptyModel, partName: "A" },
    },
  ],
};
const afterEntry = buildSolfaSystems(withEntry, 4);
assert.equal(afterEntry[0].voices.length, 1, "système 1 : S seul");
assert.equal(afterEntry[1].voices.length, 2, "système 2 : S+A (A entre)");
assert.equal(afterEntry[1].voices[1].isRestOnly, false);

const formatted = formatMeasureBeats(
  [
    { raw: "m", text: "m" },
    { raw: "-", text: "-" },
    { raw: "-", text: "-" },
    { raw: ".m", text: ".m" },
  ],
  [1, 1, 1, 2],
  4,
);
assert.equal(formatted, "m : - ! - : .m");

assert.equal(measuresPerSystemFor(4), 4);
assert.equal(measuresPerSystemFor(6), 3);

const sixFour: ScoreResult = {
  ...result,
  header: { ...result.header, timeSignature: { beats: 6, beatType: 4 } },
  voices: [
    {
      name: "Soprano",
      notation: ": : : : : : | : : : : : : | : : : : : : | : : : : : : | : : : : : : | : : : : : : | : : : : : :",
      model: emptyModel,
    },
  ],
};
const sixFourSystems = buildSolfaSystems(sixFour);
assert.equal(sixFourSystems.length, 3, "7 mesures en 6/4 → 3+3+1");
assert.equal(sixFourSystems[0].voices[0].measures.length, 3);
assert.equal(sixFourSystems[1].startNumber, 4);

// ── Largeur des cellules « denses » (fix docs/task.md #2/#3) ───────────────

// En dessous du seuil : flex-grow inchangé (1), comportement actuel préservé.
assert.equal(beatCellFlexGrow(1), 1);
assert.equal(beatCellFlexGrow(4), 1);
// Au-delà : grandit avec la longueur, plafonné.
assert.ok(beatCellFlexGrow(5) > 1);
assert.ok(beatCellFlexGrow(9) < beatCellFlexGrow(20), "grandit avec la longueur, sous le plafond");
assert.equal(beatCellFlexGrow(20), beatCellFlexGrow(100), "plafonné au-delà d'une certaine longueur");

// En dessous du seuil : police inchangée (1).
assert.equal(beatInputFontScale(1), 1);
assert.equal(beatInputFontScale(9), 1);
// Au-delà : rétrécit, jusqu'à un plancher lisible.
assert.ok(beatInputFontScale(12) < 1);
assert.ok(beatInputFontScale(12) >= 0.7);
assert.equal(beatInputFontScale(14), beatInputFontScale(50), "plancher de lisibilité");

const denseModel: VoiceModel = {
  tonic: "C",
  fifths: 0,
  timeSignature: { beats: 4, beatType: 4 },
  divisions: 4,
  clef: "treble",
  tempo: null,
  partName: "S",
  measures: [],
};

const denseResult: ScoreResult = {
  header: {
    title: "Dense",
    tonic: "C",
    timeSignature: { beats: 4, beatType: 4 },
    tempo: null,
  },
  voices: [
    {
      // Mesure 1 : normale. Mesure 2 : un temps dense (voir docs/task.md #3).
      name: "Soprano",
      notation: "d : r : m : f | s : m,m,.m,m, : l : d'd'.d'd'",
      model: denseModel,
    },
  ],
  musicxml: "",
};

const [denseSystem] = buildSolfaSystems(denseResult, 4);

// Mesure normale : toutes les colonnes gardent flex-grow: 1.
assert.deepEqual(computeBeatFlexGrow(denseSystem)[0], [1, 1, 1, 1]);
// Mesure dense : seules les colonnes réellement denses grandissent, les
// autres (` s `, ` l `) restent à 1 — la cellule dense grandit AU DÉTRIMENT
// de ses voisines de la même mesure, pas de tout le système.
const denseRow = computeBeatFlexGrow(denseSystem)[1];
assert.equal(denseRow[0], 1);
assert.ok(denseRow[1] > 1, "m,m,.m,m, doit grandir");
assert.equal(denseRow[2], 1);
assert.ok(denseRow[3] > 1, "d'd'.d'd' doit grandir");

// Un mot de paroles long fait grandir SA colonne même si la note, elle, est
// courte — et inversement, une colonne sans parole associée à une note dense
// grandit quand même (mirroring notes → paroles, cf. docs/task.md #2/#3).
const growWithLyrics = computeBeatFlexGrow(denseSystem, {
  lyricsLines: [{ "0-0": "drakidrahalahikelinareto" }],
})[0];
assert.ok(growWithLyrics[0] > 1, "un mot de paroles long fait grandir sa colonne");
assert.equal(growWithLyrics[1], 1, "les colonnes voisines ne bougent pas");

// Les overrides de saisie en cours (drafts) priment sur le texte commité.
const growWithOverride = computeBeatFlexGrow(denseSystem, {
  cellOverrides: { "Soprano::0::2": "m,m,.m,m,.m,m," },
})[0];
assert.ok(growWithOverride[2] > 1, "un override dense fait grandir sa colonne");

// Un temps couvert par un triolet garde flex-grow: 1 (périmètre exclu, voir
// le commentaire de BeatDensityOptions.voiceTriplets).
const triplets: TripletMark[] = [{ id: "t1", startMeasure: 1, startBeat: 1, spanBeats: 1 }];
const growWithTriplet = computeBeatFlexGrow(denseSystem, {
  voiceTriplets: () => triplets,
})[1];
assert.equal(growWithTriplet[1], 1, "temps triolet exclu du grandissement même si dense");

console.log("solfaScore.test.ts: ok");
