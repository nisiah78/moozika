/**
 * midi-writer-js publie un champ "types" dans son package.json mais ne le
 * référence pas dans "exports" — sous `moduleResolution: "bundler"`, TS ne
 * résout donc pas ses .d.ts fournis (bug de packaging connu du paquet). On ne
 * type ici que la surface réellement utilisée par `midiExport.ts`
 * (Track/NoteEvent/Writer avec `startTick` en ticks explicites), pas l'API
 * complète de la lib.
 */
declare module "midi-writer-js" {
  interface NoteEventOptions {
    pitch: string[];
    /** Durée. Ex. `"4"` (noire) ou, ici, `"T<n>"` = n ticks explicites. */
    duration: string;
    /** Position absolue en ticks (contourne l'enchaînement par `wait` relatifs). */
    startTick?: number;
    velocity?: number;
  }

  class NoteEvent {
    constructor(options: NoteEventOptions);
  }

  class Track {
    setTempo(bpm: number): Track;
    addTrackName(name: string): Track;
    addEvent(event: NoteEvent): Track;
  }

  class Writer {
    constructor(tracks: Track[], options?: { ticksPerBeat?: number });
    buildFile(): Uint8Array;
  }

  const MidiWriter: {
    Track: typeof Track;
    NoteEvent: typeof NoteEvent;
    Writer: typeof Writer;
  };
  export default MidiWriter;
}
