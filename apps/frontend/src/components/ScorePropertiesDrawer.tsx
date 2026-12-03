"use client";

import { useEffect, useRef, useState } from "react";
import type { ScoreResult } from "@/lib/types";
import type { ScorePropertiesDraft } from "@/lib/scoreEdit";
import { KEY_SIGNATURE_OPTIONS, formatKeyOption, keySignatureFromHeader } from "@/lib/keySignatures";
import { editableVoiceIndices, isPercussionVoice } from "@/lib/voiceAbbr";
import { Drawer } from "@/components/Drawer";
import { IconTrash } from "@/components/icons";

/**
 * Propriétés de la partition, en drawer droit (le design remplace la modale
 * centrée par un panneau glissant). La logique de brouillon est inchangée :
 * seul le contenant et le style bougent.
 *
 * « Portées » est conservé pour désigner les portées elles-mêmes — la maquette
 * fait la même distinction (« Portées / voix » ici, « Solfège » pour la notation).
 */
type DraftVoice = ScorePropertiesDraft["voices"][number];

/**
 * Déplace la portée `index` (indice d'origine) à la position `to` parmi les
 * portées VISIBLES (non supprimées). Les portées supprimées passent en fin de
 * liste : elles sont de toute façon retirées à l'application.
 */
function moveVoice(voices: DraftVoice[], index: number, to: number): DraftVoice[] {
  const visible = voices.filter((v) => !v.deleted);
  const from = visible.findIndex((v) => v.index === index);
  if (from < 0) return voices;
  const target = Math.max(0, Math.min(visible.length - 1, to));
  if (target === from) return voices;
  const reordered = [...visible];
  const [moved] = reordered.splice(from, 1);
  reordered.splice(target, 0, moved!);
  return [...reordered, ...voices.filter((v) => v.deleted)];
}

function draftFromScore(score: ScoreResult): ScorePropertiesDraft {
  const key = keySignatureFromHeader(score.header, score.voices[0]?.model.fifths);
  return {
    title: score.header.title || "",
    composer: score.header.composer || "",
    work: score.header.work || "",
    keyId: key.id,
    voices: score.voices
      .map((v, index) => ({ index, name: v.name, deleted: false }))
      .filter((_, index) => !isPercussionVoice(score.voices[index]!)),
  };
}

export function ScorePropertiesDrawer({
  score,
  mode,
  measuresPerLine,
  onMeasuresPerLineChange,
  fontScale,
  onFontScaleChange,
  onClose,
  onApply,
}: {
  score: ScoreResult;
  /** Le réglage « mesures par ligne » ne s'applique qu'en notation sol-fa. */
  mode: "score" | "solfa";
  /** `null` = mise en page automatique. Propre à la partition ouverte, non persisté. */
  measuresPerLine: number | null;
  onMeasuresPerLineChange: (value: number | null) => void;
  /** Multiplicateur de taille de police (1 = 100 %, cf. `--solfa-font-scale`).
      `null` = Auto (tailles automatiques écran/impression + rétrécissement
      par cellule dense, inchangées). */
  fontScale: number | null;
  onFontScaleChange: (value: number | null) => void;
  onClose: () => void;
  onApply: (draft: ScorePropertiesDraft, keyId: string) => void;
}) {
  const [draft, setDraft] = useState<ScorePropertiesDraft>(() => draftFromScore(score));

  useEffect(() => setDraft(draftFromScore(score)), [score]);

  const editableCount = draft.voices.filter((v) => !v.deleted).length;
  const canDelete = editableCount > 1;

  // Réorganisation par glisser (Pointer Events : souris, tactile et stylet ; le
  // drag & drop HTML5 natif est peu fiable sur mobile). La liste est réordonnée
  // EN DIRECT pendant le glisser, l'ordre n'est appliqué qu'au clic « Appliquer ».
  const [dragging, setDragging] = useState<number | null>(null);
  const rowRefs = useRef(new Map<number, HTMLDivElement>());

  const moveTo = (index: number, to: number) =>
    setDraft((d) => ({ ...d, voices: moveVoice(d.voices, index, to) }));

  const dragOver = (clientY: number) => {
    if (dragging === null) return;
    // Position cible = nombre d'autres portées dont le milieu est au-dessus du pointeur.
    let target = 0;
    for (const row of draft.voices) {
      if (row.deleted || row.index === dragging) continue;
      const rect = rowRefs.current.get(row.index)?.getBoundingClientRect();
      if (rect && clientY > rect.top + rect.height / 2) target += 1;
    }
    moveTo(dragging, target);
  };

  const requestDelete = (index: number) => {
    if (!canDelete) return;
    if (!window.confirm("Supprimer cette portée et toutes ses notes ?")) return;
    setDraft((d) => ({
      ...d,
      voices: d.voices.map((v) => (v.index === index ? { ...v, deleted: true } : v)),
    }));
  };

  return (
    <Drawer
      title="Propriétés de la partition"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className="moo-btn moo-btn--secondary">
            Annuler
          </button>
          <button
            type="button"
            disabled={!draft.title.trim()}
            onClick={() => onApply(draft, draft.keyId)}
            className="moo-btn moo-btn--primary"
          >
            Appliquer
          </button>
        </>
      }
    >
      <div className="moo-field">
        <label htmlFor="prop-title">Titre de la chanson</label>
        <input
          id="prop-title"
          className="moo-input"
          value={draft.title}
          onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
        />
      </div>

      <div className="moo-field">
        <label htmlFor="prop-composer">Compositeur</label>
        <input
          id="prop-composer"
          className="moo-input"
          placeholder="Nom du compositeur"
          value={draft.composer}
          onChange={(e) => setDraft((d) => ({ ...d, composer: e.target.value }))}
        />
      </div>

      <div className="moo-field">
        <label htmlFor="prop-work">Œuvre</label>
        <input
          id="prop-work"
          className="moo-input"
          placeholder="Op. 9, BWV 232…"
          value={draft.work}
          onChange={(e) => setDraft((d) => ({ ...d, work: e.target.value }))}
        />
      </div>

      <div className="moo-field">
        <label htmlFor="prop-key">Tonalité</label>
        <select
          id="prop-key"
          className="moo-input font-mono"
          value={draft.keyId}
          onChange={(e) => setDraft((d) => ({ ...d, keyId: e.target.value }))}
        >
          {KEY_SIGNATURE_OPTIONS.map((k) => (
            <option key={k.id} value={k.id}>
              {formatKeyOption(k)}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs opacity-60">
          Mineur la-based : le Doh reste celui de la relative majeure.
        </p>
      </div>

      {mode === "solfa" && (
        <div className="moo-field">
          <label htmlFor="prop-measures-per-line">Mesures par ligne</label>
          <div className="flex items-center gap-2">
            <input
              id="prop-measures-per-line"
              type="number"
              min={1}
              max={12}
              step={1}
              placeholder="Auto"
              className="moo-input w-20"
              value={measuresPerLine ?? ""}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw.trim() === "") {
                  onMeasuresPerLineChange(null);
                  return;
                }
                const n = Math.round(Number(raw));
                if (Number.isFinite(n)) {
                  onMeasuresPerLineChange(Math.min(12, Math.max(1, n)));
                }
              }}
            />
            {measuresPerLine !== null && (
              <button
                type="button"
                onClick={() => onMeasuresPerLineChange(null)}
                className="moo-btn moo-btn--secondary"
              >
                Auto
              </button>
            )}
          </div>
          <p className="mt-1 text-xs opacity-60">
            Vide = mise en page automatique selon la densité de la mesure. Réglage propre à cette
            partition, appliqué immédiatement et conservé jusqu&apos;à l&apos;export.
          </p>
        </div>
      )}

      {mode === "solfa" && (
        <div className="moo-field">
          <label htmlFor="prop-font-scale">Taille de police</label>
          <div className="flex items-center gap-2">
            <input
              id="prop-font-scale"
              type="number"
              min={50}
              max={200}
              step={5}
              placeholder="Auto"
              className="moo-input w-20"
              value={fontScale === null ? "" : Math.round(fontScale * 100)}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw.trim() === "") {
                  onFontScaleChange(null);
                  return;
                }
                const pct = Math.round(Number(raw));
                if (Number.isFinite(pct)) {
                  onFontScaleChange(Math.min(200, Math.max(50, pct)) / 100);
                }
              }}
            />
            <span className="text-xs opacity-60">%</span>
            {fontScale !== null && (
              <button
                type="button"
                onClick={() => onFontScaleChange(null)}
                className="moo-btn moo-btn--secondary"
              >
                Auto
              </button>
            )}
          </div>
          <p className="mt-1 text-xs opacity-60">
            Vide = taille automatique (écran et impression). S&apos;applique par-dessus le
            rétrécissement d&apos;une cellule dense, sans jamais couper un temps ou une parole.
            Réglage propre à cette partition, appliqué immédiatement et conservé jusqu&apos;à
            l&apos;export.
          </p>
        </div>
      )}

      <div>
        <div className="mb-2 text-xs opacity-80">Portées / voix</div>
        <div className="flex flex-col gap-1.5">
          {draft.voices
            .filter((row) => !row.deleted)
            .map((row, displayIdx) => (
              <div
                key={row.index}
                ref={(el) => {
                  if (el) rowRefs.current.set(row.index, el);
                  else rowRefs.current.delete(row.index);
                }}
                data-testid="voice-row"
                className={`flex items-center gap-2.5 border bg-surface-2 p-1.5 ${
                  dragging === row.index ? "border-accent opacity-80 shadow-md" : "border-divider"
                }`}
              >
                <button
                  type="button"
                  title="Glisser pour réordonner (ou flèches ↑ ↓)"
                  aria-label={`Déplacer ${row.name} (position ${displayIdx + 1} sur ${editableCount})`}
                  disabled={editableCount < 2}
                  className="grid h-[34px] w-6 flex-none cursor-grab touch-none select-none place-items-center opacity-55 hover:opacity-100 active:cursor-grabbing disabled:cursor-default disabled:opacity-20"
                  onPointerDown={(e) => {
                    if (editableCount < 2) return;
                    e.preventDefault();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDragging(row.index);
                  }}
                  onPointerMove={(e) => dragOver(e.clientY)}
                  onPointerUp={() => setDragging(null)}
                  onPointerCancel={() => setDragging(null)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                      e.preventDefault();
                      moveTo(row.index, displayIdx + (e.key === "ArrowUp" ? -1 : 1));
                    }
                  }}
                >
                  <svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true" fill="currentColor">
                    <circle cx="3" cy="3" r="1.5" />
                    <circle cx="9" cy="3" r="1.5" />
                    <circle cx="3" cy="8" r="1.5" />
                    <circle cx="9" cy="8" r="1.5" />
                    <circle cx="3" cy="13" r="1.5" />
                    <circle cx="9" cy="13" r="1.5" />
                  </svg>
                </button>
                <span className="w-5 flex-none font-mono text-[11px] opacity-55">
                  {displayIdx + 1}
                </span>
                <input
                  className="moo-input min-h-8 flex-1"
                  value={row.name}
                  aria-label={`Nom de la portée ${displayIdx + 1}`}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      voices: d.voices.map((v) =>
                        v.index === row.index ? { ...v, name: e.target.value } : v,
                      ),
                    }))
                  }
                />
                <button
                  type="button"
                  disabled={!canDelete}
                  title={canDelete ? "Supprimer la portée" : "Au moins une portée doit rester"}
                  aria-label={`Supprimer ${row.name}`}
                  onClick={() => requestDelete(row.index)}
                  className="grid h-[34px] w-[34px] flex-none place-items-center border border-divider hover:border-[var(--err)] hover:text-[var(--err)] disabled:opacity-30"
                >
                  <IconTrash size={15} />
                </button>
              </div>
            ))}
        </div>
        {editableCount > 1 && (
          <p className="mt-2 text-xs opacity-60">
            Glissez la poignée ⋮⋮ pour réordonner les portées (ex. STAB → SATB). Le nouvel ordre
            est appliqué aux deux notations au clic sur « Appliquer ».
          </p>
        )}
        {editableVoiceIndices(score.voices).length < score.voices.length && (
          <p className="mt-2 text-xs opacity-60">
            Les portées de percussion ne sont pas modifiables ici.
          </p>
        )}
      </div>
    </Drawer>
  );
}
