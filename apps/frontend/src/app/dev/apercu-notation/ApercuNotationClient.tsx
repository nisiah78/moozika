"use client";

import { useSearchParams } from "next/navigation";
import { ScoreViewer } from "@/components/ScoreViewer";
import { defaultTempoSettings } from "@/lib/tempo";
import type { ScoreResult } from "@/lib/types";
import basicSatb from "../../../../e2e/fixtures/basic-satb.json";
import denseLyricsPrintOverflow from "../../../../e2e/fixtures/dense-lyrics-print-overflow.json";

/**
 * Fixtures connues statiquement (pas de fetch dynamique) — générées via le
 * vrai pipeline sol-fa → MusicXML → ScoreResult, jamais écrites à la main
 * (voir e2e/fixtures/generate.mjs). Route interne, réservée aux tests
 * Playwright et au debug MCP — jamais liée depuis la navigation produit.
 */
const FIXTURES: Record<string, ScoreResult> = {
  "basic-satb": basicSatb as ScoreResult,
  "dense-lyrics-print-overflow": denseLyricsPrintOverflow as ScoreResult,
};

function noop() {}

export function ApercuNotationClient() {
  const params = useSearchParams();
  const fixtureName = params.get("fixture") ?? "basic-satb";
  const mode = params.get("mode") === "score" ? "score" : "solfa";
  const measuresPerLineParam = params.get("measuresPerLine");
  const measuresPerLine = measuresPerLineParam ? Number(measuresPerLineParam) : null;

  const fixture = FIXTURES[fixtureName];
  if (!fixture) {
    return <p data-testid="notation-preview-error">Fixture inconnue : {fixtureName}</p>;
  }

  const tempo = defaultTempoSettings(fixture);

  return (
    <div data-testid="notation-preview" style={{ padding: 24 }}>
      <ScoreViewer
        result={fixture}
        mode={mode}
        tempo={tempo}
        onTempoChange={noop}
        onChange={noop}
        readOnly
        measuresPerLine={measuresPerLine}
      />
    </div>
  );
}
