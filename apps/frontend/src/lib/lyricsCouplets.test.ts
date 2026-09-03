/**
 *   npx tsx src/lib/lyricsCouplets.test.ts
 */
import assert from "node:assert/strict";
import { normalizeBeatLyricsCouplets } from "./lyricsCouplets";

// Absent / vide -> aucun couplet.
assert.deepEqual(normalizeBeatLyricsCouplets(undefined), []);
assert.deepEqual(normalizeBeatLyricsCouplets([]), []);

// Ancien format plat (scores en base avant ce correctif) : élevé en couplet unique.
assert.deepEqual(normalizeBeatLyricsCouplets(["mot0", null, "mot1"]), [
  ["mot0", null, "mot1"],
]);

// Nouveau format imbriqué multi-couplet : repris tel quel.
assert.deepEqual(
  normalizeBeatLyricsCouplets([
    ["c1t0", null, "c1t2"],
    ["c2t0", "c2t1", null],
  ]),
  [
    ["c1t0", null, "c1t2"],
    ["c2t0", "c2t1", null],
  ],
);

console.log("lyricsCouplets.test.ts: ok");
