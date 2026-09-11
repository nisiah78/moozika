"use client";

import { IconMinus, IconPlus, IconSearch } from "@/components/icons";
import { SHEET_ZOOM_MAX, SHEET_ZOOM_MIN, SHEET_ZOOM_STEP, clampSheetZoom } from "@/lib/sheetZoom";

/**
 * Zoom de la feuille, façon zoom navigateur : loupe (reset à 100%) + "−" /
 * pourcentage / "+". Le pourcentage est plafonné dans sheetZoom.ts (10rem
 * de marge max de chaque côté de la feuille) — les boutons se désactivent
 * simplement aux bornes, pas de valeur invalide possible.
 */
export function SheetZoomControl({
  value,
  onChange,
  className = "",
}: {
  value: number;
  onChange: (next: number) => void;
  className?: string;
}) {
  const step = (delta: number) => onChange(clampSheetZoom(value + delta));

  return (
    <div className={`moo-zoom ${className}`.trim()} role="group" aria-label="Zoom de la feuille">
      <button
        type="button"
        className="moo-zoom__reset"
        onClick={() => onChange(SHEET_ZOOM_MIN)}
        disabled={value === SHEET_ZOOM_MIN}
        title="Réinitialiser le zoom (100%)"
        aria-label="Réinitialiser le zoom"
      >
        <IconSearch size={14} />
      </button>
      <button
        type="button"
        className="moo-zoom__step"
        onClick={() => step(-SHEET_ZOOM_STEP)}
        disabled={value <= SHEET_ZOOM_MIN}
        title="Réduire"
        aria-label="Réduire le zoom"
      >
        <IconMinus size={13} />
      </button>
      <span className="moo-zoom__pct" aria-live="polite">
        {Math.round(value)}%
      </span>
      <button
        type="button"
        className="moo-zoom__step"
        onClick={() => step(SHEET_ZOOM_STEP)}
        disabled={value >= SHEET_ZOOM_MAX}
        title="Agrandir"
        aria-label="Agrandir le zoom"
      >
        <IconPlus size={13} />
      </button>
    </div>
  );
}
