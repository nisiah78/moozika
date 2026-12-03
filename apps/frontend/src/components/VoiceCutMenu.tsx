"use client";

import { Popover, PopoverTitle } from "@/components/Popover";

/**
 * Menu à 2 choix ouvert par la poubelle à côté d'une voix, DANS un système :
 * la suppression peut rester scopée à ce système (silence local) ou couper
 * la voix jusqu'à la fin de la partition (comme `enterMeasure`, en sens
 * inverse). Voir `silenceVoiceRange`/`cutVoiceFromMeasure` dans
 * `lib/scoreEdit.ts`.
 */
export function VoiceCutMenu({
  x,
  y,
  voiceName,
  alreadySilentHere,
  onClearSystem,
  onCutFromHere,
  onClose,
}: {
  x: number;
  y: number;
  voiceName: string;
  /** Cette voix est déjà silencieuse sur le système cliqué (courant pour une
      voix divisi qui ne chante qu'à certains passages) — « vider ce système »
      n'aurait alors aucun effet visible, désactivé avec une explication
      plutôt que de laisser croire à un bug. */
  alreadySilentHere: boolean;
  onClearSystem: () => void;
  onCutFromHere: () => void;
  onClose: () => void;
}) {
  return (
    <Popover
      x={x}
      y={y}
      onClose={onClose}
      level={90}
      ariaLabel={`Supprimer la voix ${voiceName}`}
      className="w-64"
    >
      <PopoverTitle>Supprimer {voiceName}</PopoverTitle>
      <div className="py-1 text-sm">
        <button
          type="button"
          className="block w-full px-3 py-1.5 text-left hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
          disabled={alreadySilentHere}
          title={alreadySilentHere ? "Déjà silencieuse sur ce système" : undefined}
          onClick={onClearSystem}
        >
          Sur ce système uniquement
          {alreadySilentHere && (
            <span className="block text-xs opacity-70">Déjà silencieuse ici</span>
          )}
        </button>
        <button
          type="button"
          className="block w-full px-3 py-1.5 text-left hover:bg-surface"
          onClick={onCutFromHere}
        >
          À partir d&apos;ici jusqu&apos;à la fin
        </button>
      </div>
    </Popover>
  );
}
