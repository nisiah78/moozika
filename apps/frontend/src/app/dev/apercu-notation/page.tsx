import { Suspense } from "react";
import { ApercuNotationClient } from "./ApercuNotationClient";

/**
 * Rendu isolé d'une fixture ScoreResult (?fixture=&mode=solfa|score), sans
 * dépendance réseau — utilisé par les tests Playwright (apps/frontend/e2e/)
 * et le debug MCP interactif. Pas dans la navigation produit (AppShell reste
 * monté, cf. layout racine unique : les tests scopent leur capture au
 * conteneur `[data-testid="notation-preview"]`, jamais à la page entière).
 */
export default function ApercuNotationPage() {
  return (
    <Suspense fallback={null}>
      <ApercuNotationClient />
    </Suspense>
  );
}
