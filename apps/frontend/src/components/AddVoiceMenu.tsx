"use client";

import { Popover, PopoverTitle } from "@/components/Popover";

/**
 * Petit menu : soit réintégrer une voix qui existe ailleurs dans la
 * partition mais manque sur ce système, soit dédoubler (divisi) une voix
 * déjà présente à partir de la mesure cliquée. La voix choisie pour le
 * divisi devient « V1 » et une « V2 » silencieuse est ajoutée.
 */
export function AddVoiceMenu({
  x,
  y,
  voices,
  missingVoices,
  onSelect,
  onAddMissing,
  onClose,
}: {
  x: number;
  y: number;
  voices: { name: string; label: string }[];
  /** Voix de la partition absentes du système cliqué (ex. Tenor présent
      ailleurs mais pas ici) — section séparée, au-dessus du divisi. */
  missingVoices: { name: string; label: string }[];
  onSelect: (voiceName: string) => void;
  onAddMissing: (voiceName: string) => void;
  onClose: () => void;
}) {
  return (
    <Popover x={x} y={y} onClose={onClose} level={90} ariaLabel="Ajouter une voix" className="w-56">
      {missingVoices.length > 0 && (
        <>
          <PopoverTitle>Ajouter les voix</PopoverTitle>
          <div className="max-h-64 overflow-auto border-b border-divider py-1 text-sm">
            {missingVoices.map((v) => (
              <button
                key={v.name}
                type="button"
                className="block w-full px-3 py-1.5 text-left hover:bg-surface"
                onClick={() => onAddMissing(v.name)}
              >
                {v.label}
              </button>
            ))}
          </div>
        </>
      )}
      <PopoverTitle>Dédoubler une voix</PopoverTitle>
      <div className="max-h-64 overflow-auto py-1 text-sm">
        {voices.length === 0 ? (
          <p className="px-3 py-1.5 opacity-50">Aucune voix</p>
        ) : (
          voices.map((v) => (
            <button
              key={v.name}
              type="button"
              className="block w-full px-3 py-1.5 text-left hover:bg-surface"
              onClick={() => onSelect(v.name)}
            >
              {v.label}
            </button>
          ))
        )}
      </div>
    </Popover>
  );
}
