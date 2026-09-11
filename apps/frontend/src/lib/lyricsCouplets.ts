// Normalisation de `Measure.beatLyrics` — voir le commentaire du champ dans
// `types.ts`. Point d'entrée UNIQUE pour lire ce champ : il accepte les deux
// formats JSON (ancien plat à un seul couplet, nouveau imbriqué multi-couplet)
// et renvoie toujours `[couplet][temps]`, symétrique de
// `_normalize_beat_lyrics` côté omr-service (`app/solfa/model.py`).

/** `couplets[coupletIndex][beatIndex]` — `null`/absent = pas de mot à ce temps. */
export type BeatLyricsCouplets = (string | null)[][];

export function normalizeBeatLyricsCouplets(
  raw: (string | null)[][] | (string | null)[] | undefined,
): BeatLyricsCouplets {
  if (!raw || raw.length === 0) return [];
  return Array.isArray(raw[0])
    ? (raw as (string | null)[][])
    : [raw as (string | null)[]];
}

/** Étendue (mesures ABSOLUES, 0-based, inclusives) d'une ligne de paroles
 * propre à une voix — reflet UI de `LyricsRange` (voir `types.ts`).
 * `endMeasure` absent = jusqu'à la fin, suit la partition. */
export type VoiceLyricsRange = { startMeasure: number; endMeasure?: number };

/** Les 3 choix du popup ouvert par le bouton « + » d'une portée. */
export type VoiceLyricsScope = "system" | "all" | "fromHere";

/** Traduit un choix du popup en étendue de mesures, à partir de la portée
 * (système) sur laquelle le bouton a été cliqué. */
export function rangeForVoiceLyricsScope(
  scope: VoiceLyricsScope,
  systemStartMeasure: number,
  systemMeasureCount: number,
): VoiceLyricsRange {
  switch (scope) {
    case "system":
      return {
        startMeasure: systemStartMeasure,
        endMeasure: systemStartMeasure + Math.max(0, systemMeasureCount - 1),
      };
    case "fromHere":
      return { startMeasure: systemStartMeasure };
    case "all":
    default:
      return { startMeasure: 0 };
  }
}

export function measureInLyricsRange(
  range: VoiceLyricsRange,
  measureAbs: number,
): boolean {
  return (
    measureAbs >= range.startMeasure &&
    (range.endMeasure == null || measureAbs <= range.endMeasure)
  );
}
