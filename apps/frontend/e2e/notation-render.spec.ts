import { test, expect } from "@playwright/test";

/**
 * Régression visuelle du rendu de notation, sur la route de preview isolée
 * (apps/frontend/src/app/dev/apercu-notation/). Fixtures générées via le vrai
 * pipeline sol-fa → MusicXML → ScoreResult (e2e/fixtures/generate.mjs),
 * jamais écrites à la main.
 */

async function waitForNotationReady(page: import("@playwright/test").Page) {
  await page.waitForSelector('[data-testid="notation-preview"]');
  await page.evaluate(() => document.fonts.ready);
}

test("rendu sol-fa écran : basic-satb", async ({ page }) => {
  await page.goto("/dev/apercu-notation?fixture=basic-satb&mode=solfa");
  await waitForNotationReady(page);
  await expect(page.locator('[data-testid="notation-preview"]')).toHaveScreenshot(
    "basic-satb-solfa-screen.png",
  );
});

test("rendu portée écran : basic-satb", async ({ page }) => {
  await page.goto("/dev/apercu-notation?fixture=basic-satb&mode=score");
  await waitForNotationReady(page);
  await expect(page.locator('[data-testid="notation-preview"]')).toHaveScreenshot(
    "basic-satb-score-screen.png",
  );
});

test("impression : jamais de retour à la ligne dans une cellule dense (régression)", async ({
  page,
}) => {
  // Viewport étroit délibéré : à la largeur par défaut (1280px), le mot de
  // paroles long de cette fixture tient sur une ligne même sans le fix (grow
  // de colonne + rétrécissement de police suffisent) — le bug ne se manifeste
  // que quand la cellule est vraiment à l'étroit. Sans ce resserrement, ce
  // test passerait par accident et ne couvrirait rien (vérifié : reproduit le
  // wrap à 420px avec l'ancien CSS, jamais à 1280px).
  await page.setViewportSize({ width: 420, height: 700 });
  await page.goto("/dev/apercu-notation?fixture=dense-lyrics-print-overflow&mode=solfa");
  await waitForNotationReady(page);

  // `emulateMedia` seul ne suffit pas : le mode impression de SolfaScore.tsx
  // est un état React (`printLayout`) qui ne bascule que sur l'événement DOM
  // `beforeprint` — sans lui, le DOM garde de vrais <input> (qui clippent
  // toujours, jamais de wrap possible) au lieu des <span> réellement utilisés
  // à l'impression. Sans ce dispatch, ce test ne couvrirait rien du chemin de
  // code buggé (cf. docs/error.pdf).
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));

  const container = page.locator('[data-testid="notation-preview"]');

  // Assertion structurelle, AVANT le screenshot : indépendante de toute
  // baseline, c'est elle qui documente précisément l'invariant. `.solfa-note-
  // input`/`.solfa-lyric-input` sont des flex items (blockifiés) : `element.
  // getClientRects()` renvoie TOUJOURS 1 rect (sa boîte de bloc), qu'il y ait
  // wrap interne ou non — il faut interroger le NŒUD TEXTE via une Range pour
  // obtenir 1 rect par ligne visuelle réelle.
  const wrapped = await container.evaluate((el) => {
    const cells = el.querySelectorAll(".solfa-note-input, .solfa-lyric-input");
    return Array.from(cells).filter((cell) => {
      const textNode = cell.firstChild;
      if (!textNode || textNode.nodeType !== Node.TEXT_NODE) return false;
      const range = document.createRange();
      range.selectNodeContents(textNode);
      return range.getClientRects().length > 1;
    }).length;
  });
  expect(wrapped, "aucune cellule note/parole ne doit retourner à la ligne").toBe(0);

  await expect(container).toHaveScreenshot("dense-lyrics-print-overflow.png");
});
