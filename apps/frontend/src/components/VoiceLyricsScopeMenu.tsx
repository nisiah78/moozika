"use client";

import { Popover, PopoverItem, PopoverTitle } from "@/components/Popover";
import type { VoiceLyricsScope } from "@/lib/lyricsCouplets";

/**
 * Popup ouvert par le bouton « + » avant une portée : choisit l'étendue de la
 * nouvelle ligne de paroles propre à cette voix (voir `rangeForVoiceLyricsScope`).
 */
export function VoiceLyricsScopeMenu({
  x,
  y,
  voiceLabel,
  onSelect,
  onClose,
}: {
  x: number;
  y: number;
  voiceLabel: string;
  onSelect: (scope: VoiceLyricsScope) => void;
  onClose: () => void;
}) {
  return (
    <Popover
      x={x}
      y={y}
      onClose={onClose}
      level={90}
      ariaLabel={`Paroles pour ${voiceLabel}`}
      className="w-64"
    >
      <PopoverTitle>Paroles pour {voiceLabel}</PopoverTitle>
      <div className="py-1">
        <PopoverItem onClick={() => onSelect("system")}>
          Cette portée uniquement
        </PopoverItem>
        <PopoverItem onClick={() => onSelect("all")}>
          Toute la partition (du début à la fin)
        </PopoverItem>
        <PopoverItem onClick={() => onSelect("fromHere")}>
          À partir de cette portée
        </PopoverItem>
      </div>
    </Popover>
  );
}
