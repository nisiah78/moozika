"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { TransposeDirection } from "@/lib/movableDo";

const DIRECTION_OPTIONS: Array<{ id: TransposeDirection; label: string }> = [
  { id: "up", label: "Vers le haut" },
  { id: "down", label: "Vers le bas" },
];

/**
 * Boîte de dialogue centrée (pas un `Drawer` glissant : décision courte, pas
 * un formulaire) posée par-dessus tout le reste — `z-[60]`, au-dessus du
 * `Drawer` propriétés (`z-50`) qui vient de se refermer derrière elle.
 *
 * Mêmes mécaniques que `Drawer` (portail, `Escape`, `aria-modal`) : cf. ses
 * commentaires pour le pourquoi du portail sur `document.body`.
 *
 * Deux étapes : le choix transposer/garder, puis — seulement si transposer —
 * la direction.
 *
 * ATTENTION à l'intuition trompeuse de « garder » : le sol-fa est mouvable-do,
 * donc syllabe / hauteur absolue / tonique sont liées — on ne peut geler que
 * DEUX des trois. « Transposer » décale la syllabe ÉCRITE elle-même du nombre
 * de degrés séparant les deux toniques (la hauteur absolue change, PAS la
 * syllabe). « Garder » fait l'inverse : il gèle la hauteur absolue (la portée,
 * `note.pitch`) et c'est le sol-fa qui est recalculé pour la nouvelle tonique
 * côté serveur (`to_solfa` dans omr-service) — les syllabes CHANGENT, ce n'est
 * PAS un simple renommage d'étiquette. Pour une tonalité très éloignée de la
 * tonalité réelle (ex. Fa → Do#), certaines notes peuvent même devenir
 * irreprésentables en sol-fa (altération hors ±1 ton relatif à l'armure) et
 * l'appel serveur échoue en 422 (voir le message d'erreur, qui situe la voix
 * et la mesure en cause).
 */
export function TonalityChangeModal({
  fromLabel,
  toLabel,
  onTranspose,
  onKeepPitches,
  onCancel,
}: {
  fromLabel: string;
  toLabel: string;
  onTranspose: (direction: TransposeDirection) => void;
  onKeepPitches: () => void;
  onCancel: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [stage, setStage] = useState<"choice" | "direction">("choice");
  const [direction, setDirection] = useState<TransposeDirection>("up");

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);

  if (!mounted) return null;

  return createPortal(
    <div className="print:hidden">
      <div
        className="fixed inset-0 z-[59]"
        style={{ background: "rgba(0, 0, 0, 0.45)" }}
        role="presentation"
        onClick={onCancel}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Changement de tonalité"
        className="fixed left-1/2 top-1/2 z-[60] w-[min(420px,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 border-2 border-divider p-6 shadow-lg"
        style={{
          background: "var(--color-surface, #211c15)",
          color: "var(--color-text, #f2ebda)",
        }}
      >
        <h3 className="m-0 text-[20px]">Changement de tonalité</h3>

        {stage === "choice" ? (
          <>
            <p className="mt-3 text-sm opacity-80">
              {fromLabel} → {toLabel}. Soit les syllabes sol-fa écrites se
              décalent du nombre de degrés séparant les deux tonalités
              (transposition — la portée change, le sol-fa reste), soit les
              hauteurs de la portée restent identiques et c&rsquo;est le
              sol-fa qui est recalculé pour la nouvelle tonique (utile si la
              tonalité avait été mal détectée) — dans ce second cas, les
              syllabes vont donc changer, et pour une tonalité très éloignée
              certaines notes peuvent devenir impossibles à écrire en sol-fa.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setStage("direction")}
                className="moo-btn moo-btn--primary w-full"
              >
                Transposer les notes vers {toLabel}
              </button>
              <button
                type="button"
                onClick={onKeepPitches}
                className="moo-btn moo-btn--secondary w-full"
              >
                Garder la portée, recalculer le sol-fa
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="moo-btn moo-btn--secondary w-full opacity-70"
              >
                Annuler
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-3 text-sm opacity-80">
              Dans quel sens déplacer les notes vers {toLabel} ?
            </p>
            <div className="mt-4 flex flex-col gap-2">
              {DIRECTION_OPTIONS.map((opt) => (
                <label
                  key={opt.id}
                  className="flex items-center gap-2.5 border border-divider bg-surface-2 p-2.5 text-sm"
                >
                  <input
                    type="radio"
                    name="tonality-direction"
                    checked={direction === opt.id}
                    onChange={() => setDirection(opt.id)}
                  />
                  {opt.label}
                </label>
              ))}
            </div>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onTranspose(direction)}
                className="moo-btn moo-btn--primary w-full"
              >
                Confirmer
              </button>
              <button
                type="button"
                onClick={() => setStage("choice")}
                className="moo-btn moo-btn--secondary w-full"
              >
                Retour
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
