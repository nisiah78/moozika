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
