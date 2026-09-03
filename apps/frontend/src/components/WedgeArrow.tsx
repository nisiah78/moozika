"use client";

/**
 * Soufflet crescendo/decrescendo : deux traits qui convergent vers une
 * pointe (crescendo : pointe à gauche, ouvert à droite ; decrescendo :
 * l'inverse), comme sur une portée classique — pas un glyphe texte étiré.
 */
export function WedgeArrow({ direction }: { direction: "crescendo" | "diminuendo" }) {
  return (
    <span className={`solfa-wedge-arrow solfa-wedge-arrow--${direction}`} aria-hidden>
      <span className="solfa-wedge-arrow__line solfa-wedge-arrow__line--top" />
      <span className="solfa-wedge-arrow__line solfa-wedge-arrow__line--bottom" />
    </span>
  );
}
