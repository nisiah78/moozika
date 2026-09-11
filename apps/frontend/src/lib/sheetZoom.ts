/**
 * Zoom de la feuille de partition (éditeur/preview), façon zoom navigateur :
 * un pourcentage où 100% == la largeur actuelle (`--moo-sheet-max-w` dans
 * globals.css). Le plafond n'est pas arbitraire : il correspond à un ajout
 * d'au plus 10rem de chaque côté (gauche + droite) de la feuille, exprimé en
 * pourcentage pour rester cohérent avec le contrôle "+"/"−".
 *
 * Le calcul suppose la largeur de base en rem (960px / 16 = 60rem) — si
 * `--moo-sheet-max-w` change dans globals.css, `SHEET_BASE_MAX_WIDTH_REM`
 * doit suivre.
 */

const SHEET_BASE_MAX_WIDTH_REM = 60; // 960px à 16px/rem — cf. .moo-sheet
const SHEET_ZOOM_MAX_EXTRA_REM_PER_SIDE = 10;

export const SHEET_ZOOM_MIN = 100;
export const SHEET_ZOOM_STEP = 10;
export const SHEET_ZOOM_MAX = Math.round(
  ((SHEET_BASE_MAX_WIDTH_REM + 2 * SHEET_ZOOM_MAX_EXTRA_REM_PER_SIDE) / SHEET_BASE_MAX_WIDTH_REM) *
    100,
);

export function clampSheetZoom(pct: number): number {
  return Math.min(SHEET_ZOOM_MAX, Math.max(SHEET_ZOOM_MIN, pct));
}
