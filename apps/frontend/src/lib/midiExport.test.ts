/**
 * Checks purs sur l'export MIDI (pas de DOM, pas de lib externe pour lire le
 * fichier généré) — exécuter : node --experimental-strip-types src/lib/midiExport.test.ts
 * On vérifie l'en-tête du chunk MThd (format SMF, RFC/spec MIDI standard) :
 * offset 10-11 = numTracks (big-endian). C'est le point le plus susceptible de
 * régresser silencieusement si le filtrage par voix casse (ex. une piste vide
 * ajoutée pour une voix désactivée).
 */
import assert from "node:assert/strict";
import { scoreToMidiBytes, midiFileSlug } from "./midiExport";
import type { ScoreResult, VoiceModel } from "./types";

const model: VoiceModel = {
  tonic: "C",
  fifths: 0,
  timeSignature: { beats: 4, beatType: 4 },
  divisions: 4,
  clef: "G",
  tempo: 120,
  partName: "Soprano",
  measures: [
    {
      number: 1,
      notes: [
        {
          isRest: false,
          duration: 4,
          type: "quarter",
          dots: 0,
          pitch: { step: "C", alter: 0, octave: 4, syllable: "d" },
          tieStart: false,
          tieStop: false,
        },
      ],
    },
  ],
};

const score: ScoreResult = {
  header: { title: "Été Hivernal", tonic: "C", timeSignature: { beats: 4, beatType: 4 }, tempo: 120 },
  voices: [
    { name: "Soprano", notation: "", model },
    {
      name: "Alto",
      notation: "",
      model: {
        ...model,
        partName: "Alto",
        measures: [
          {
            number: 1,
            notes: [
              {
                isRest: false,
                duration: 4,
                type: "quarter",
                dots: 0,
                pitch: { step: "G", alter: 0, octave: 3, syllable: "s" },
                tieStart: false,
                tieStop: false,
              },
            ],
          },
        ],
      },
    },
  ],
  musicxml: "",
};

function numTracks(bytes: Uint8Array): number {
  return (bytes[10] << 8) | bytes[11];
}

const allBytes = scoreToMidiBytes(score);
assert.equal(String.fromCharCode(...allBytes.slice(0, 4)), "MThd");
assert.equal(numTracks(allBytes), 2);

// Filtrage par voix : une seule voix sélectionnée → une seule piste.
const soloBytes = scoreToMidiBytes(score, new Set(["Soprano"]));
assert.equal(numTracks(soloBytes), 1);

// Aucune voix sélectionnée : erreur explicite plutôt qu'un fichier MIDI vide.
assert.throws(() => scoreToMidiBytes(score, new Set()));

assert.equal(midiFileSlug("Été Hivernal"), "ete-hivernal");
assert.equal(midiFileSlug(""), "partition");

console.log("midiExport.test.ts: ok");
