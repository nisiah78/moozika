// Régénère les fixtures ScoreResult (apps/frontend/e2e/fixtures/*.json) à
// partir des JSON intermédiaires produits par
// apps/omr-service/scripts/gen_e2e_fixture.py (forme MusicXmlParseResponse),
// en repassant par la même fonction que l'import réel du frontend
// (musicXmlResponseToScoreResult) — jamais un ScoreResult écrit à la main.
//
// Usage (depuis apps/frontend) :
//   cd ../omr-service && PYTHONPATH=. python3 scripts/gen_e2e_fixture.py basic-satb > /tmp/basic-satb.json
//   cd ../omr-service && PYTHONPATH=. python3 scripts/gen_e2e_fixture.py dense-lyrics-print-overflow > /tmp/dense.json
//   cd ../frontend && npx tsx e2e/fixtures/generate.mjs /tmp/basic-satb.json basic-satb
//   cd ../frontend && npx tsx e2e/fixtures/generate.mjs /tmp/dense.json dense-lyrics-print-overflow
//
// Ce script n'est PAS appelé par les tests ni la CI — seulement à la main,
// quand on ajoute/regénère une fixture.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { musicXmlResponseToScoreResult } from "../../src/lib/scoreImport.ts";

const [, , srcPath, outName] = process.argv;
if (!srcPath || !outName) {
  console.error("usage: generate.mjs <source.json> <nom-fixture>");
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(srcPath, "utf-8"));
const { musicxml, ...response } = data;
const file = new File([musicxml ?? ""], `${outName}.xml`, { type: "application/xml" });
const result = musicXmlResponseToScoreResult(response, file, musicxml ?? "");

const outDir = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.join(outDir, `${outName}.json`);
fs.writeFileSync(outPath, JSON.stringify(result, null, 2) + "\n");
console.log("wrote", outPath);
