/**
 * Mise en page sol-fa tonique (style recueils malgaches).
 * Aligne les voix d'un système colonne par colonne pour que | : ! restent
 * verticaux, comme sur une feuille typographiée.
 */

import type { ScoreResult, TripletMark, Voice } from "./types";
import {
  beatScheduleForModel,
  solfaPulseCount,
} from "./measureDirectives";
import { tripletRoleAt } from "./triplets";

export const MEASURES_PER_SYSTEM = 4;

/** Au-delà de 6 temps/mesure, moins de mesures par ligne pour garder les notes lisibles. */
export function measuresPerSystemFor(beatsPerMeasure: number): number {
  return beatsPerMeasure >= 6 ? 3 : MEASURES_PER_SYSTEM;
}

/**
 * Mise en page à l'impression : la page a une largeur fixe (pas de défilement
 * horizontal comme à l'écran), donc on resserre le nombre de mesures par ligne
 * quand chaque mesure compte beaucoup de cellules, sinon les notes s'entassent.
 * Le critère est le nombre de temps/cellules par mesure (`solfaPulseCount`) :
 *   ≥ 10 → 2 mesures/système · 4-9 → 3 · ≤ 3 → 4.
 */
export function printMeasuresPerSystemFor(beatsPerMeasure: number): number {
  if (beatsPerMeasure >= 10) return 2;
  if (beatsPerMeasure >= 4) return 3;
  return MEASURES_PER_SYSTEM;
}

export interface SolfaBeat {
  raw: string;
  /** Affichage (espaces pour silences). */
  text: string;
}

export interface SolfaMeasure {
  beats: SolfaBeat[];
}

export interface SolfaVoiceLine {
  name: string;
  measures: SolfaMeasure[];
  /** True si la ligne n'a que des silences sur ce système. */
  isRestOnly: boolean;
}

export interface SolfaSystem {
  startNumber: number;
  voices: SolfaVoiceLine[];
  /** Largeurs max par (mesure, temps) pour aligner les colonnes. */
  colWidths: number[][];
}

function splitBeats(measure: string): string[] {
  return measure.split(/[:!]/).map((b) => b.trim());
}

/** Retire les annotations de mesure émises par to_solfa : (6/8), (Doh=F), [D.C.]… */
export function stripMeasureAnnotations(raw: string): string {
  let s = raw.trim();
  let prev = "";
  while (s !== prev) {
    prev = s;
    s = s.replace(/^\([^)]*\)\s*/, "").replace(/^\[[^\]]*\]\s*/, "").trim();
  }
  return s;
}

function isRestOnlyMeasure(beats: string[]): boolean {
  // Silences purs (vides). Les tenues « - » seules sans note
  // comptent comme silence de grille dans l'intro.
  return beats.every((b) => b === "" || (/^[\s\-]*$/.test(b) && !/[a-zA-Z]/.test(b)));
}

function parseVoiceMeasures(notation: string): string[][] {
  return notation
    .split("|")
    .map((m) => splitBeats(stripMeasureAnnotations(m)))
    .filter((beats) => beats.length > 0);
}

function padBeats(beats: string[], n: number): string[] {
  const out = beats.slice(0, n);
  while (out.length < n) out.push("");
  return out;
}

function beatDisplay(raw: string): string {
  return raw === "" ? "" : raw;
}

/**
 * Separators intra-mesure : en 4/4 traditionnel, « ! » marque la mi-mesure.
 * Ex. ``m : - ! - : .m``.
 */
export function formatMeasureBeats(
  beats: SolfaBeat[],
  widths: number[],
  beatsPerMeasure: number,
): string {
  const parts: string[] = [];
  for (let i = 0; i < beats.length; i++) {
    const w = widths[i] ?? 1;
    const text = beats[i].text.padEnd(w, " ");
    parts.push(text);
    if (i < beats.length - 1) {
      const mid = beatsPerMeasure > 0 && i + 1 === Math.floor(beatsPerMeasure / 2);
      parts.push(mid ? " ! " : " : ");
    }
  }
  return parts.join("");
}

/** Schedule de pulsations sol-fa pour chaque mesure du score. */
export function beatScheduleForScore(
  result: ScoreResult,
  measureCount: number,
): number[] {
  const model = result.voices[0]?.model;
  if (model && model.measures.length > 0) {
    return beatScheduleForModel(model, measureCount);
  }
  const { beats, beatType } = result.header.timeSignature;
  const pulses = solfaPulseCount(beats || 4, beatType || 4);
  return Array.from({ length: Math.max(1, measureCount) }, () => pulses);
}

export function buildSolfaSystems(
  result: ScoreResult,
  measuresPerSystem?: number,
): SolfaSystem[] {
  const headerBeats = result.header.timeSignature.beats || 4;
  const headerBeatType = result.header.timeSignature.beatType || 4;
  const headerPulses = solfaPulseCount(headerBeats, headerBeatType);
  const mps = measuresPerSystem ?? measuresPerSystemFor(headerPulses);
  const parsed = result.voices.map((v) => parseVoiceMeasures(v.notation));
  const nMeasures = Math.max(0, ...parsed.map((p) => p.length));
  if (nMeasures === 0) return [];

  const schedule = beatScheduleForScore(result, nMeasures);
  const entered = result.voices.map(() => false);
  const systems: SolfaSystem[] = [];

  for (let start = 0; start < nMeasures; start += mps) {
    const end = Math.min(start + mps, nMeasures);
    const span = end - start;

    const voiceLines: SolfaVoiceLine[] = result.voices.map((v: Voice, vi) => {
      const measures: SolfaMeasure[] = [];
      for (let i = 0; i < span; i++) {
        const abs = start + i;
        const bpm = schedule[abs] ?? headerPulses;
        const rawBeats = padBeats(parsed[vi][abs] ?? [], bpm);
        measures.push({
          beats: rawBeats.map((raw) => ({ raw, text: beatDisplay(raw) })),
        });
      }
      const isRestOnly = measures.every((m) =>
        isRestOnlyMeasure(m.beats.map((b) => b.raw)),
      );
      if (!isRestOnly) entered[vi] = true;
      return { name: v.name, measures, isRestOnly };
    });

    // Intro : soprano seul. Dès qu'une voix a chanté, on garde sa ligne
    // (barres vides si silence) pour coller au layout SATB du recueil.
    // Une voix ajoutée par divisi (enterMeasure) apparaît dès le système qui
    // atteint sa mesure d'entrée, même si elle est encore silencieuse.
    const visible = voiceLines.filter((vl, i) => {
      if (i === 0 || entered[i]) return true;
      const enter = result.voices[i]?.model?.enterMeasure;
      return enter != null && enter < end;
    });

    const colWidths: number[][] = Array.from({ length: span }, (_, mi) => {
      const bpm = schedule[start + mi] ?? headerPulses;
      return Array.from({ length: bpm }, (_, bi) =>
        Math.max(1, ...visible.map((vl) => vl.measures[mi].beats[bi]?.text.length ?? 1)),
      );
    });

    systems.push({
      startNumber: start + 1,
      voices: visible,
      colWidths,
    });
  }

  return systems;
}

/* ══════════════════════════════════════════════════════════════════════════
   Largeur des cellules « denses »
   Depuis 5bcd3a2, chaque temps d'une mesure a la même largeur, y compris
   entre la rangée de notes et la rangée de paroles (l'un des deux se
   désaligne sinon, cf. le commentaire de `.solfa-sep--ghost` dans
   globals.css). Un temps dont le contenu (note OU parole) est plus long que
   les autres a donc besoin de PLUS de largeur que ses voisins, sans casser
   cet alignement : la seule façon de le faire sans désaligner les mesures
   entre elles (`.solfa-measure` garde flex:1, donc sa largeur totale ne
   bouge jamais) est de réclamer cette largeur AUX AUTRES temps de LA MÊME
   mesure (flex-grow > 1 sur `.solfa-beat-group`), et d'appliquer EXACTEMENT
   le même flex-grow, colonne par colonne, à TOUTES les rangées d'un système
   (nuances, chaque voix, chaque ligne de paroles) — sinon la colonne dense
   ne recoupe plus la même largeur d'une rangée à l'autre.
   ══════════════════════════════════════════════════════════════════════════ */

/** Longueur de contenu en dessous de laquelle une cellule garde flex-grow: 1
 * (comportement actuel, inchangé pour l'immense majorité des temps). */
const DENSE_BEAT_THRESHOLD = 4;

/** Plafond du grandissement d'une cellule dense par rapport à ses voisines
 * (flex-grow: 1) — sans plafond, un temps extrême viderait toutes les
 * autres cellules de la mesure. */
const DENSE_BEAT_MAX_GROW = 3.5;

/** Longueur au-delà de laquelle le grandissement de colonne seul (plafonné
 * ci-dessus) ne suffit plus à tout montrer : `beatInputFontScale` prend le
 * relais pour cette cellule précise (pas de mirroring nécessaire : la police
 * ne change que l'affichage DANS la cellule, jamais sa largeur). */
const FONT_SHRINK_START = 9;
const FONT_SHRINK_FLOOR = 0.7;

/**
 * flex-grow CSS d'une colonne (temps) d'après la longueur de son contenu le
 * plus dense. En dessous du seuil : 1, la cellule garde exactement la même
 * largeur qu'aujourd'hui. Au-delà, elle grandit au détriment de ses
 * voisines de la même mesure (le total de la mesure ne change pas, cf.
 * commentaire de section) — plafonné pour rester lisible.
 */
export function beatCellFlexGrow(contentLength: number): number {
  if (contentLength <= DENSE_BEAT_THRESHOLD) return 1;
  const extra = contentLength - DENSE_BEAT_THRESHOLD;
  return Math.min(DENSE_BEAT_MAX_GROW, 1 + extra * 0.45);
}

/**
 * Échelle de `font-size` (1 = taille normale) d'un champ dont le CONTENU
 * PROPRE dépasse ce que le grandissement de colonne peut raisonnablement
 * absorber. Purement local à la cellule : n'affecte pas la largeur, donc pas
 * de désalignement possible avec les autres rangées.
 */
export function beatInputFontScale(contentLength: number): number {
  if (contentLength <= FONT_SHRINK_START) return 1;
  const extra = contentLength - FONT_SHRINK_START;
  return Math.max(FONT_SHRINK_FLOOR, 1 - extra * 0.06);
}

/** Forme minimale d'une ligne de paroles propre à une voix — dupliquée
 * (plutôt qu'importée de `lyricsCouplets`) pour la même raison que
 * `solfaMarkdown.ts` : ce module reste un calcul de layout pur, découplé du
 * composant d'édition. */
type VoiceLyricsWords = { words: Record<string, string> };

export interface BeatDensityOptions {
  /** Overrides de saisie en cours (drafts non encore commités). */
  cellOverrides?: Record<string, string>;
  /** Couplets généraux (rangée « paroles » commune à tout le système). */
  lyricsLines?: Record<string, string>[];
  /** Couplets propres à une voix, par nom de voix. */
  voiceLyricsLines?: Record<string, VoiceLyricsWords[]>;
  /** Triolets déclarés par voix — un temps couvert par un triolet, dans
   * N'IMPORTE QUELLE voix, garde flex-grow: 1 (périmètre volontairement
   * exclu : `.solfa-beat-group--triplet-pair` a déjà son propre flex fixe,
   * et les rangées paroles/nuances ne savent pas fusionner 2 temps en 1
   * comme le fait la rangée de notes pour un triolet sur 2 temps — mêler
   * les deux logiques désalignerait plus qu'il ne corrigerait). */
  voiceTriplets?: (voiceName: string) => TripletMark[] | undefined;
}

/**
 * flex-grow par (mesure, temps) d'un système entier — UNE SEULE grille,
 * calculée une fois puis appliquée identiquement à `.solfa-beat-group` /
 * `.solfa-beat-group--meta` de chaque rangée (voir le commentaire de
 * section). `system.colWidths` (longueur des notes seules, figée au moment
 * du dernier parse) ne convient pas ici : il faut la longueur ACTUELLE
 * (overrides de saisie compris) et les paroles, absentes de `colWidths`.
 */
export function computeBeatFlexGrow(
  system: SolfaSystem,
  options: BeatDensityOptions = {},
): number[][] {
  const { cellOverrides = {}, lyricsLines = [], voiceLyricsLines = {}, voiceTriplets } = options;
  const startMeasureAbs = system.startNumber - 1;
  const primary = system.voices[0];
  if (!primary) return [];

  return primary.measures.map((measure, mi) => {
    const measureAbs = startMeasureAbs + mi;
    const beatCount = measure.beats.length;
    return Array.from({ length: beatCount }, (_, bi) => {
      const tripletHere =
        voiceTriplets != null &&
        system.voices.some(
          (voice) => tripletRoleAt(voiceTriplets(voice.name), measureAbs, bi) != null,
        );
      if (tripletHere) return 1;

      let maxLen = 0;
      for (const voice of system.voices) {
        const beat = voice.measures[mi]?.beats[bi];
        if (!beat) continue;
        const key = `${voice.name}::${measureAbs}::${bi}`;
        const text = cellOverrides[key] ?? beat.raw;
        if (text.length > maxLen) maxLen = text.length;
      }
      for (const lyrics of lyricsLines) {
        const text = lyrics[`${measureAbs}-${bi}`]?.trim();
        if (text && text.length > maxLen) maxLen = text.length;
      }
      for (const lines of Object.values(voiceLyricsLines)) {
        for (const line of lines) {
          const text = line.words[`${measureAbs}-${bi}`]?.trim();
          if (text && text.length > maxLen) maxLen = text.length;
        }
      }
      return beatCellFlexGrow(maxLen);
    });
  });
}
