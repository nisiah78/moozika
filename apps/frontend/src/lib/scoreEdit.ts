import type { Measure, NoteEl, ScoreResult, TripletMark, Voice, VoiceModel } from "@/lib/types";
import { modelToMusicxml, type ModelToMusicxmlMeta } from "@/lib/scoresApi";
import type { AbsPitch } from "@/lib/staffPitch";
import { syllableOfPitch, tonicStepDistance, type ResolvedPitch, type TransposeDirection } from "@/lib/movableDo";
import { isTripletPairContinuation, tripletSpanBeatsAt } from "@/lib/triplets";
import {
  applyKeySignature,
  keySignatureFromHeader,
  type KeySignatureEntry,
} from "@/lib/keySignatures";
import { isPercussionVoice, editableVoiceIndices } from "@/lib/voiceAbbr";
import {
  shiftNotationByDegree,
  shiftPitchesByDegree,
  shiftNotationByOctave,
  shiftPitchesByOctave,
} from "@/lib/measureDirectives";

export function cloneScore(result: ScoreResult): ScoreResult {
  return JSON.parse(JSON.stringify(result)) as ScoreResult;
}

export function durationForType(
  type: string,
  divisions: number,
  dots = 0,
): number {
  const map: Record<string, number> = {
    whole: divisions * 4,
    half: divisions * 2,
    quarter: divisions,
    eighth: Math.max(1, Math.floor(divisions / 2)),
    "16th": Math.max(1, Math.floor(divisions / 4)),
  };
  let d = map[type] ?? divisions;
  // Point d'augmentation : +½, +¼, …
  let add = d;
  for (let i = 0; i < dots; i++) {
    add = Math.floor(add / 2);
    if (add < 1) break;
    d += add;
  }
  return d;
}

function syllableForPitch(
  pitch: AbsPitch & { syllable?: string },
  tonic: string,
  dohOctave: number,
): string {
  if (pitch.syllable) return pitch.syllable;
  try {
    return syllableOfPitch(
      pitch.step,
      pitch.alter,
      pitch.octave,
      tonic,
      dohOctave,
    ).core;
  } catch {
    return pitch.step.charAt(0).toLowerCase();
  }
}

export function applyNotePitch(
  note: NoteEl,
  pitch: (AbsPitch & { syllable?: string }) | null,
  isRest: boolean,
  tonic = "C",
  dohOctave = 4,
): void {
  note.isRest = isRest;
  if (isRest) {
    note.pitch = null;
  } else {
    note.pitch = {
      step: pitch!.step,
      alter: pitch!.alter,
      octave: pitch!.octave,
      syllable: syllableForPitch(pitch!, tonic, dohOctave),
    };
  }
}

/** Change la valeur rythmique (ronde…16e) en préservant hauteur / silence. */
export function applyNoteDuration(
  note: NoteEl,
  type: string,
  divisions: number,
  dots = 0,
): void {
  note.type = type;
  note.dots = Math.max(0, Math.min(2, dots));
  note.duration = durationForType(type, divisions, note.dots);
}

export function makeNote(
  model: VoiceModel,
  pitch: (AbsPitch & { syllable?: string }) | ResolvedPitch | null,
  isRest: boolean,
  type = "quarter",
  dots = 0,
): NoteEl {
  const tonic = model.tonic || "C";
  const dohOctave = model.dohOctave ?? 4;
  const d = Math.max(0, Math.min(2, dots));
  return {
    isRest,
    duration: durationForType(type, model.divisions || 1, d),
    type,
    dots: d,
    pitch: isRest
      ? null
      : {
          step: pitch!.step,
          alter: pitch!.alter,
          octave: pitch!.octave,
          syllable: syllableForPitch(pitch!, tonic, dohOctave),
        },
    tieStart: false,
    tieStop: false,
  };
}

/** Reconstruit la notation sol-fa d'une voix depuis la grille de mesures/temps. */
export function rebuildVoiceNotation(
  measures: string[][],
  beatsPerMeasure: number | number[],
  meterPrefixes?: Array<
    { beats?: number; beatType?: number; keyTonic?: string } | null | undefined
  >,
  triplets?: TripletMark[],
): string {
  const schedule: number[] =
    typeof beatsPerMeasure === "number"
      ? measures.map(() => beatsPerMeasure)
      : (() => {
          const s = [...beatsPerMeasure];
          const last = s[s.length - 1] ?? 4;
          while (s.length < measures.length) s.push(last);
          return s;
        })();

  return measures
    .map((beats, mi) => {
      const bpm = schedule[mi] ?? schedule[schedule.length - 1] ?? 4;
      const padded = [...beats];
      while (padded.length < bpm) padded.push("");
      const mid = Math.floor(bpm / 2);
      const parts: string[] = [];
      let i = 0;
      while (i < bpm) {
        if (isTripletPairContinuation(triplets, mi, i)) {
          i++;
          continue;
        }
        parts.push(padded[i].trim());
        const span = tripletSpanBeatsAt(triplets, mi, i) ?? 1;
        const nextI = i + span;
        if (nextI < bpm) {
          parts.push(nextI - 1 === mid ? "!" : ":");
        }
        i = nextI;
      }
      // Préfixes de tête : (N/M) mètre puis (Doh=X) tonalité — relus par le
      // parseur pour re-résoudre les hauteurs contre la tonique courante.
      const p = meterPrefixes?.[mi];
      let prefix = "";
      if (p) {
        if (p.beats != null && p.beatType != null) prefix += `(${p.beats}/${p.beatType}) `;
        if (p.keyTonic) prefix += `(Doh=${p.keyTonic}) `;
      }
      return prefix + parts.join(" ");
    })
    .join(" | ");
}

/** Vide UNE mesure de notation (garde le préfixe de métrique éventuel, vide
 * les cellules entre séparateurs `:`/`!`). Brique commune à `blankNotationLike`
 * (toute la voix) et `blankNotationRange` (une plage seulement). */
function blankMeasureText(t: string): string {
  const pm = t.match(/^\(([^)]*)\)\s*/);
  const prefix = pm ? pm[0] : "";
  const body = pm ? t.slice(pm[0].length) : t;
  const blanked = body
    .split(/([:!])/)
    .map((tok) => (tok === ":" || tok === "!" ? tok : ""))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return (prefix + blanked).trim();
}

/**
 * Vide les cellules d'une notation en conservant sa structure (nombre de
 * mesures, de temps, séparateurs `:`/`!`, préfixes de métrique). Sert à donner
 * à une voix ajoutée des cellules vides (= silences) prêtes à être remplies.
 */
export function blankNotationLike(notation: string): string {
  return notation
    .split("|")
    .map((m) => {
      const t = m.trim();
      return t ? blankMeasureText(t) : "";
    })
    .filter(Boolean)
    .join(" | ");
}

/** Comme `blankNotationLike`, mais uniquement pour les mesures (0-based,
 * absolues) de `[fromMeasureAbs, toMeasureAbsExclusive)` — les autres sont
 * laissées intactes. Sert à « vider » une voix sur une plage précise (un
 * système) sans toucher au reste de la partition. */
function blankNotationRange(
  notation: string,
  fromMeasureAbs: number,
  toMeasureAbsExclusive: number,
): string {
  return notation
    .split("|")
    .map((m, mi) => {
      const t = m.trim();
      if (!t) return "";
      if (mi < fromMeasureAbs || mi >= toMeasureAbsExclusive) return t;
      return blankMeasureText(t);
    })
    .filter(Boolean)
    .join(" | ");
}

/** Remplace par des silences réels (modèle ET notation texte) les mesures
 * `[fromMeasureAbs, toMeasureAbsExclusive)` d'une voix, mutée en place. Les
 * autres champs de la mesure (métrique, armure, directions…) sont préservés. */
function blankMeasuresInRange(
  voice: Voice,
  fromMeasureAbs: number,
  toMeasureAbsExclusive: number,
): void {
  voice.model.measures = voice.model.measures.map((m, mi) => {
    if (mi < fromMeasureAbs || mi >= toMeasureAbsExclusive) return m;
    return {
      ...m,
      notes: m.notes.map((n) => ({
        ...n,
        isRest: true,
        pitch: null,
        tieStart: false,
        tieStop: false,
      })),
    };
  });
  voice.notation = blankNotationRange(voice.notation, fromMeasureAbs, toMeasureAbsExclusive);
}

/**
 * Supprime une voix pour UN SEUL système : ses mesures dans
 * `[fromMeasureAbs, toMeasureAbsExclusive)` deviennent des silences réels,
 * le reste de la partition (avant/après) n'est pas touché. La voix reste
 * visible (ligne silencieuse) ailleurs dans la partition.
 */
export function silenceVoiceRange(
  score: ScoreResult,
  voiceName: string,
  fromMeasureAbs: number,
  toMeasureAbsExclusive: number,
): ScoreResult {
  const next = cloneScore(score);
  const vi = next.voices.findIndex((v) => v.name === voiceName);
  if (vi < 0) return score;
  const voice = next.voices[vi];
  if (isPercussionVoice(voice)) {
    throw new Error("Impossible de vider une portée de percussion");
  }
  const from = Math.max(0, Math.floor(fromMeasureAbs));
  const to = Math.max(from, Math.floor(toMeasureAbsExclusive));
  blankMeasuresInRange(voice, from, to);
  return next;
}

/**
 * Supprime une voix À PARTIR d'une mesure jusqu'à la fin de la partition :
 * ses mesures deviennent des silences réels et `exitMeasure` la masque du
 * rendu sol-fa à partir du système correspondant (symétrique de
 * `splitVoiceForDivisi`/`enterMeasure`). Les mesures précédentes ne sont pas
 * touchées — la voix reste intacte plus tôt dans la partition.
 */
export function cutVoiceFromMeasure(
  score: ScoreResult,
  voiceName: string,
  fromMeasureAbs: number,
): ScoreResult {
  const next = cloneScore(score);
  const vi = next.voices.findIndex((v) => v.name === voiceName);
  if (vi < 0) return score;
  const voice = next.voices[vi];
  if (isPercussionVoice(voice)) {
    throw new Error("Impossible de supprimer une portée de percussion");
  }
  const from = Math.max(0, Math.floor(fromMeasureAbs));
  blankMeasuresInRange(voice, from, voice.model.measures.length);
  voice.model.exitMeasure = from;
  return next;
}

/**
 * Réintègre sur un système une voix qui existe ailleurs dans la partition
 * mais n'est pas visible ici — symétrique de `cutVoiceFromMeasure` : lève un
 * `exitMeasure` antérieur s'il masquait ce système, et avance `enterMeasure`
 * si la voix n'était pas encore entrée à ce point. Ne touche ni `measures`
 * ni `notation` : la voix redevient visible telle quelle (silences si elle
 * n'avait encore rien chanté), à compléter ensuite dans l'éditeur.
 */
export function restoreVoiceToSystem(
  score: ScoreResult,
  voiceName: string,
  fromMeasureAbs: number,
): ScoreResult {
  const next = cloneScore(score);
  const vi = next.voices.findIndex((v) => v.name === voiceName);
  if (vi < 0) return score;
  const model = next.voices[vi].model;
  const from = Math.max(0, Math.floor(fromMeasureAbs));
  if (model.exitMeasure != null && model.exitMeasure <= from) {
    delete model.exitMeasure;
  }
  if (model.enterMeasure == null || model.enterMeasure > from) {
    model.enterMeasure = from;
  }
  return next;
}

/**
 * Découpe une voix en **divisi** : la voix cible devient « <base> 1 » et une
 * nouvelle voix silencieuse « <base> N » est insérée juste après, entrant à la
 * mesure `fromMeasureAbs` (0-based). La nouvelle voix reprend le squelette
 * rythmique de la cible mais toutes ses notes sont des silences, et sa notation
 * est vidée (cellules à remplir). Retourne le score muté — à régénérer ensuite
 * (`regenerateFromModels`) pour reconstruire le MusicXML pivot.
 */
export function splitVoiceForDivisi(
  result: ScoreResult,
  targetVoiceName: string,
  fromMeasureAbs: number,
): { score: ScoreResult; newVoiceName: string } {
  const next = cloneScore(result);
  const ti = next.voices.findIndex((v) => v.name === targetVoiceName);
  if (ti < 0) return { score: result, newVoiceName: targetVoiceName };
  const target = next.voices[ti];

  const base = targetVoiceName.replace(/\s*\d+$/, "").trim() || targetVoiceName;
  const usedIndices = next.voices
    .filter((v) => v.name.replace(/\s*\d+$/, "").trim() === base)
    .map((v) => {
      const m = v.name.match(/(\d+)\s*$/);
      return m ? Number(m[1]) : 1;
    });
  const newVoiceName = `${base} ${Math.max(1, ...usedIndices) + 1}`;

  // La cible sans index prend « 1 » (S → S1), puis on ajoute S2.
  if (!/\d\s*$/.test(target.name)) {
    target.name = `${base} 1`;
    target.model.partName = `${base} 1`;
  }

  // Nouvelle voix : même squelette rythmique, notes → silences.
  const restMeasures: Measure[] = target.model.measures.map((m) => ({
    number: m.number,
    notes: m.notes.map((n) => ({
      isRest: true,
      duration: n.duration,
      type: n.type,
      dots: n.dots,
      pitch: null,
      tieStart: false,
      tieStop: false,
    })),
    ...(m.timeSignature ? { timeSignature: m.timeSignature } : {}),
    ...(m.keyFifths != null
      ? { keyFifths: m.keyFifths, keyTonic: m.keyTonic }
      : {}),
    ...(m.implicit ? { implicit: m.implicit } : {}),
  }));

  const model: VoiceModel = {
    tonic: target.model.tonic,
    fifths: target.model.fifths,
    timeSignature: target.model.timeSignature,
    divisions: target.model.divisions,
    clef: target.model.clef,
    tempo: null,
    partName: newVoiceName,
    measures: restMeasures,
    dohOctave: target.model.dohOctave,
    enterMeasure: Math.max(0, Math.floor(fromMeasureAbs)),
  };

  next.voices.splice(ti + 1, 0, {
    name: newVoiceName,
    notation: blankNotationLike(target.notation),
    model,
  });

  return { score: next, newVoiceName };
}

export function renameVoice(score: ScoreResult, index: number, newName: string): ScoreResult {
  const next = cloneScore(score);
  const voice = next.voices[index];
  if (!voice) return score;
  const trimmed = newName.trim();
  if (!trimmed) return score;
  voice.name = trimmed;
  voice.model.partName = trimmed;
  return next;
}

export function removeVoice(score: ScoreResult, index: number): ScoreResult {
  const next = cloneScore(score);
  const voice = next.voices[index];
  if (!voice) return score;
  if (isPercussionVoice(voice)) {
    throw new Error("Impossible de supprimer une portée de percussion");
  }
  const editable = editableVoiceIndices(next.voices);
  if (editable.length <= 1) {
    throw new Error("Au moins une portée doit rester");
  }
  next.voices.splice(index, 1);
  return next;
}

/** Le Doh (mouvable-do) change-t-il pour cette tonalité ? Sinon, transposer
 * ou garder les notes revient au même — pas la peine de demander à l'utilisateur. */
export function keyChangeShiftsDoh(
  score: ScoreResult,
  keyEntry: KeySignatureEntry,
): boolean {
  const prev = keySignatureFromHeader(
    score.header,
    score.voices[0]?.model.fifths,
  );
  return prev.doh !== applyKeySignature(keyEntry).tonic;
}

export function applyGlobalKeyChange(
  score: ScoreResult,
  keyEntry: KeySignatureEntry,
  /** true = transposer (la syllabe ÉCRITE se décale du nombre de degrés
   * séparant les deux toniques) ; false = garder la portée (hauteur absolue
   * gelée ici) — ATTENTION : le sol-fa n'est PAS gelé pour autant, il sera
   * recalculé depuis la portée par le serveur au regen qui suit (voir le
   * commentaire plus bas, sur la boucle des voix). */
  transpose = true,
  /** Sens de la transposition (ignoré si `transpose` est false). */
  direction: TransposeDirection = "up",
): ScoreResult {
  const next = cloneScore(score);
  const prev = keySignatureFromHeader(
    next.header,
    next.voices[0]?.model.fifths,
  );
  const { tonic, mode, fifths } = applyKeySignature(keyEntry);
  const dohChanged = prev.doh !== tonic;

  next.header.tonic = tonic;
  next.header.mode = mode;
  next.header.fifths = fifths;

  // Décalage de degré : magnitude PARTAGÉE par « haut » et « bas » (le plus
  // court des deux sens, ex. Fa→Do : 3 degrés — une quarte — dans les deux
  // cas), seul le signe change. Confirmé par l'exemple donné : Fa→Do « s »
  // devient « d » vers le haut, « r » vers le bas (magnitude 3 des deux
  // côtés, pas 4 en montant / 3 en descendant séparément).
  const { up, down } = tonicStepDistance(prev.doh, tonic);
  const magnitude = Math.min(up, down) || Math.max(up, down);
  const degreeShift = direction === "up" ? magnitude : -magnitude;

  for (const voice of next.voices) {
    voice.model.tonic = tonic;
    voice.model.fifths = fifths;
    voice.model.mode = mode;
    // « Garder la portée » (transpose=false) ne touche délibérément ICI ni
    // note.pitch ni note.pitch.syllable ni voice.notation — seule l'étiquette
    // de tonalité change dans CE modèle client. Sert à corriger une tonalité
    // mal détectée (ex. Audiveris) sans décaler les hauteurs déjà correctes.
    // Mais ce n'est PAS la fin de l'histoire : `applyScoreProperties` positionne
    // `needsRegen = true` dès que la tonique change, et le regen qui suit
    // (`regenerateFromModels` → omr-service `to_solfa`) RECALCULE les syllabes
    // sol-fa de chaque note à partir de sa hauteur absolue gelée ici, sous la
    // NOUVELLE tonique. Les syllabes affichées changent donc bel et bien après
    // coup — et pour une tonalité très éloignée de la tonalité réelle, une
    // note peut même devenir irreprésentable en sol-fa (delta > ±1 relatif à
    // l'armure) et faire échouer le regen en 422. Ce n'est pas un bug : c'est
    // la conséquence inévitable du mouvable-do (syllabe/hauteur/tonique sont
    // liées, geler la hauteur en changeant la tonique DOIT changer la syllabe).
    if (!dohChanged || !transpose || degreeShift === 0) continue;
    const dohOctave = voice.model.dohOctave ?? 4;
    shiftPitchesByDegree(voice.model, 0, prev.doh, tonic, dohOctave, degreeShift);
    voice.notation = shiftNotationByDegree(voice.notation, 0, degreeShift, voice.model);
  }
  return next;
}

/**
 * Décale TOUTE une voix (modèle + notation écrite) de ±1 octave — pendant
 * sol-fa de `shiftVoiceOctave` dans `StaffEditor.tsx` (portée). Corrige une
 * erreur d'octave (OMR ou saisie) sans changer le degré/la syllabe écrite ;
 * réversible d'un clic. L'appelant reste responsable de borner l'octave
 * résultante (0–9, cf. `Pitch.octave`) avant d'appliquer ce décalage.
 */
export function shiftVoiceOctave(
  score: ScoreResult,
  voiceIndex: number,
  delta: number,
): ScoreResult {
  const next = cloneScore(score);
  const voice = next.voices[voiceIndex];
  if (!voice) return score;
  shiftPitchesByOctave(voice.model, delta);
  voice.notation = shiftNotationByOctave(voice.notation, delta);
  return next;
}

export interface ScorePropertiesDraft {
  title: string;
  composer: string;
  work: string;
  keyId: string;
  /** Ordre du tableau = ordre d'affichage voulu des portées éditables. */
  voices: Array<{ index: number; name: string; deleted?: boolean }>;
}

/**
 * Ordre final des voix (indices d'origine) après réorganisation dans le brouillon.
 *
 * Les portées éditables prennent l'ordre du brouillon dans les emplacements
 * qu'elles occupaient ; les portées absentes du brouillon (percussions, non
 * modifiables ici) gardent leur emplacement absolu. Si le brouillon ne couvre pas
 * exactement les portées éditables (score changé entre-temps), l'ordre d'origine
 * est conservé plutôt que de deviner.
 */
export function reorderedVoiceIndices(total: number, draftOrder: number[]): number[] {
  const identity = Array.from({ length: total }, (_, i) => i);
  const inDraft = new Set(draftOrder);
  const slots = identity.filter((i) => inDraft.has(i));
  if (
    slots.length !== draftOrder.length ||
    draftOrder.some((i) => !Number.isInteger(i) || i < 0 || i >= total)
  ) {
    return identity;
  }
  const order = [...identity];
  slots.forEach((slot, k) => {
    order[slot] = draftOrder[k]!;
  });
  return order;
}

export function applyScoreProperties(
  score: ScoreResult,
  draft: ScorePropertiesDraft,
  keyEntry: KeySignatureEntry,
  /** Ignoré si la tonalité ne change pas de Doh. Cf. `keyChangeShiftsDoh`. */
  transpose = true,
  direction: TransposeDirection = "up",
): { score: ScoreResult; needsRegen: boolean } {
  let next = cloneScore(score);
  let needsRegen = false;

  next.header.title = draft.title.trim() || "Sans titre";
  next.header.composer = draft.composer.trim() || undefined;
  next.header.work = draft.work.trim() || undefined;

  const prevKey = keySignatureFromHeader(next.header, next.voices[0]?.model.fifths);
  if (prevKey.id !== keyEntry.id) {
    next = applyGlobalKeyChange(next, keyEntry, transpose, direction);
    needsRegen = true;
  }

  const draftByIndex = new Map(draft.voices.map((v) => [v.index, v]));

  // Réorganisation (drag & drop du drawer) : on parcourt les voix dans l'ordre
  // voulu. Les états propres à une voix (enterMeasure, triplets…) voyagent avec
  // l'objet Voice, et `regenerateFromModels` les ré-attache dans ce nouvel ordre.
  const order = reorderedVoiceIndices(
    next.voices.length,
    draft.voices.map((v) => v.index),
  );
  if (order.some((src, pos) => src !== pos)) needsRegen = true;

  const newVoices: Voice[] = [];
  for (const i of order) {
    const row = draftByIndex.get(i);
    if (row?.deleted) continue;
    const voice = next.voices[i]!;
    const trimmed = (row?.name ?? voice.name).trim();
    if (trimmed !== voice.name) {
      voice.name = trimmed;
      voice.model.partName = trimmed;
      needsRegen = true;
    }
    newVoices.push(voice);
  }

  if (newVoices.length !== next.voices.length && editableVoiceIndices(newVoices).length < 1) {
    throw new Error("Au moins une portée doit rester");
  }
  next.voices = newVoices;
  if (newVoices.length !== score.voices.length) needsRegen = true;

  return { score: next, needsRegen };
}

export async function regenerateFromModels(
  result: ScoreResult,
  voices: Voice[],
): Promise<ScoreResult> {
  const prevTriplets = voices.map((v) => v.model.triplets);
  // enterMeasure (divisi) n'existe pas en MusicXML : à re-attacher par index.
  const prevEnter = voices.map((v) => v.model.enterMeasure);
  // exitMeasure (coupure de voix) : même piège, symétrique de enterMeasure.
  const prevExit = voices.map((v) => v.model.exitMeasure);
  // lyricsRanges (portée des paroles propres à une voix) : même piège, non
  // exprimée en MusicXML.
  const prevLyricsRanges = voices.map((v) => v.model.lyricsRanges);
  // Ne jamais écraser la notation éditeur par to_solfa du backend :
  // avec divisions=12 (triolets), un to_solfa non aligné réécrivait
  // « d : r : m : f » en « d : - : - : r » et cassait les mesures voisines.
  const prevNotation = voices.map((v) => v.notation);
  const meta: ModelToMusicxmlMeta = {
    title: result.header.title || "",
    composer: result.header.composer,
    work: result.header.work,
  };
  const converted = await modelToMusicxml(
    voices.map((v) => v.model),
    meta,
  );
  const outVoices = (converted.voices?.length ? converted.voices : voices).map(
    (v, i) => ({
      ...v,
      name: voices[i]?.name ?? v.name,
      notation: prevNotation[i] ?? v.notation,
      model: {
        ...v.model,
        triplets: prevTriplets[i] ?? v.model.triplets,
        enterMeasure: prevEnter[i] ?? v.model.enterMeasure,
        exitMeasure: prevExit[i] ?? v.model.exitMeasure,
        lyricsRanges: prevLyricsRanges[i] ?? v.model.lyricsRanges,
        partName: voices[i]?.model.partName || v.model.partName,
        mode: voices[i]?.model.mode ?? v.model.mode,
      },
    }),
  );
  return {
    ...result,
    voices: outVoices,
    musicxml: converted.musicxml,
    uploadedFile: undefined,
  };
}

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080").replace(
  /\/$/,
  "",
);

/** Parse une notation sol-fa via Symfony → omr (ou proxy Next en secours). */
export async function parseSolfaNotation(
  notation: string,
  tonic: string,
  clef: string,
  beats?: number,
  beatType?: number,
  triplets?: TripletMark[],
): Promise<{ model: VoiceModel; musicxml: string }> {
  // `beats`/`beat_type` transmis pour PRÉSERVER la signature à l'édition : sans
  // eux le re-parse retombe sur beat_type=4 (ex. 10/8 → 10/4, rejeté par le back).
  const body = JSON.stringify({
    notation,
    tonic,
    clef,
    doh_octave: 4,
    ...(beats != null ? { beats } : {}),
    ...(beatType != null ? { beat_type: beatType } : {}),
    ...(triplets?.length
      ? {
          triplets: triplets.map((t) => ({
            startMeasure: t.startMeasure,
            startBeat: t.startBeat,
            spanBeats: t.spanBeats,
          })),
        }
      : {}),
  });
  let res = await fetch(`${API_URL}/convert/solfa-parse`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body,
  });
  if (res.status === 404) {
    res = await fetch("/api/solfa/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body,
    });
  }
  const data = (await res.json()) as {
    model?: VoiceModel;
    musicxml?: string;
    detail?: string;
  };
  if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
  if (!data.model) throw new Error("Réponse parse sans model");
  return { model: data.model, musicxml: data.musicxml || "" };
}
