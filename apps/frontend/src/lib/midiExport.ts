/**
 * Export MIDI (.mid) du ScoreResult, une piste par voix — construit à partir de
 * `scoreToVoiceEvents` (playback.ts) : mêmes hauteurs, même tempo et même
 * alignement de mesures que ce qui est entendu au piano. L'export ne redérive
 * rien indépendamment de la lecture, pour ne jamais diverger d'elle.
 *
 * Chaque `ScheduledNote` (temps/durée en secondes) est replacé en ticks avec un
 * `startTick` explicite par note plutôt qu'un enchaînement de `wait` relatifs :
 * cela place aussi les silences (écarts entre la fin d'une note et le début de
 * la suivante) sans calcul de rest dédié, et évite toute dérive d'arrondi
 * cumulée sur une pièce longue.
 */
import MidiWriter from "midi-writer-js";
import { scoreToVoiceEvents } from "./playback";
import { defaultTempoSettings, resolveQuarterBpm, type TempoSettings } from "./tempo";
import type { ScoreResult } from "./types";

const TICKS_PER_BEAT = 128;
const DEFAULT_TEMPO = 90;
const VELOCITY = 80;

/** Score (voix sélectionnées) → octets d'un fichier MIDI (.mid), une piste par voix. */
export function scoreToMidiBytes(
  result: ScoreResult,
  enabledVoices?: ReadonlySet<string>,
  tempoSettings?: TempoSettings,
): Uint8Array {
  const settings = tempoSettings ?? defaultTempoSettings(result);
  const bpm = resolveQuarterBpm(settings) || DEFAULT_TEMPO;
  const ticksPerSecond = (TICKS_PER_BEAT * bpm) / 60;

  const perVoice = scoreToVoiceEvents(result, enabledVoices, tempoSettings);
  if (perVoice.length === 0) {
    throw new Error("Aucune voix sélectionnée à exporter.");
  }

  const tracks = perVoice.map(({ name, events }) => {
    const track = new MidiWriter.Track();
    track.setTempo(bpm);
    track.addTrackName(name);
    for (const e of events) {
      const startTick = Math.round(e.time * ticksPerSecond);
      const durationTicks = Math.max(1, Math.round(e.duration * ticksPerSecond));
      track.addEvent(
        new MidiWriter.NoteEvent({
          pitch: [e.note],
          duration: `T${durationTicks}`,
          startTick,
          velocity: VELOCITY,
        }),
      );
    }
    return track;
  });

  const writer = new MidiWriter.Writer(tracks, { ticksPerBeat: TICKS_PER_BEAT });
  return writer.buildFile();
}

/** Slug de nom de fichier à partir d'un titre libre (même règle que l'export Markdown). */
export function midiFileSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "partition"
  );
}

/** Déclenche le téléchargement du fichier MIDI dans le navigateur. */
export function downloadMidi(
  result: ScoreResult,
  enabledVoices?: ReadonlySet<string>,
  tempoSettings?: TempoSettings,
  filename?: string,
): void {
  const bytes = scoreToMidiBytes(result, enabledVoices, tempoSettings);
  const blob = new Blob([bytes], { type: "audio/midi" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename ?? midiFileSlug(result.header.title)}.mid`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
