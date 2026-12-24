/** La forme de la corde : une ligne qui pend, plus un peu sous chaque chose qu'on y accroche. */

/** `a` : où, de 0 à 1 ; `p` : de combien le poids tire vers le bas, en pixels. */
export interface Poids {
  a: number;
  p: number;
}

const tente = (u: number, a: number) => (u < a ? u / a : (1 - u) / (1 - a));

/** De combien la corde descend en `u`. Près d'une poulie, un poids ne tire presque plus. */
export function fleche(u: number, creux: number, poids: readonly Poids[]): number {
  let y = 4 * u * (1 - u) * creux;
  for (const { a, p } of poids)
    if (a > 0.001 && a < 0.999) y += p * tente(u, a) * Math.min(1, 6 * a * (1 - a));
  return y;
}

/** Le tracé SVG entre `de` et `vers`, pour une corde de `largeur` pixels accrochée à `haut`. */
export function trace(
  largeur: number,
  haut: number,
  creux: number,
  poids: readonly Poids[],
  de = 0,
  vers = 1,
): string {
  const pas = Math.max(2, Math.ceil(70 * (vers - de)));
  let d = "";
  for (let i = 0; i <= pas; i++) {
    const u = de + ((vers - de) * i) / pas;
    d += `${i ? "L" : "M"}${(u * largeur).toFixed(1)} ${(haut + fleche(u, creux, poids)).toFixed(1)}`;
  }
  return d;
}
