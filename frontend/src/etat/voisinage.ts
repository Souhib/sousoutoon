/** La télécommande : quel élément vient dans cette direction ? */

export interface Boite {
  x: number;
  y: number;
  l: number;
  h: number;
}

export type Sens = "gauche" | "droite" | "haut" | "bas";

/** Deux rangées à moins de cela, en pixels, se touchent presque. */
const PRES = 30;

/** D'une corde, on n'est jamais « en face » : elle passe devant tout le monde. */
const corde = (b: Boite) => b.l > 400 && b.l > 5 * b.h;

/** L'écart entre deux intervalles, 0 s'ils se recouvrent. */
const ecart = (a: number, la: number, b: number, lb: number) =>
  Math.max(0, Math.max(a, b) - Math.min(a + la, b + lb));

/**
 * L'indice du plus proche voisin, ou -1. On juge sur les bords et non sur les centres : une longue corde
 * et un petit bouton se trouvent l'un l'autre où qu'ils soient.
 */
export function plusProche(ici: Boite, autres: readonly Boite[], sens: Sens): number {
  const couche = sens === "gauche" || sens === "droite";
  const signe = sens === "droite" || sens === "bas" ? 1 : -1;
  let mieux = -1;
  let note = Infinity;
  autres.forEach((b, i) => {
    const dx = b.x + b.l / 2 - ici.x - ici.l / 2;
    const dy = b.y + b.h / 2 - ici.y - ici.h / 2;
    const travers = couche ? ecart(ici.y, ici.h, b.y, b.h) : ecart(ici.x, ici.l, b.x, b.l);
    const loin = couche ? ecart(ici.x, ici.l, b.x, b.l) : ecart(ici.y, ici.h, b.y, b.h);
    // Il commence après mon milieu : une fenêtre d'à côté, un peu plus haute, n'est pas « au-dessus ».
    if ((couche ? dx * signe - b.l / 2 : dy * signe - b.h / 2) < 0) return;
    // À gauche et à droite, on reste sur la rangée, ou au pire sur sa voisine immédiate.
    if (couche && travers > PRES) return;
    // Deux lignes l'une sur l'autre se touchent : à égalité, on reste sur la sienne.
    const centre = couche ? Math.abs(dy) * 0.1 : Math.abs(dx) * (corde(ici) || corde(b) ? 0 : 0.5);
    const n = loin + travers * (couche ? 40 : 2) + centre;
    if (n < note) [mieux, note] = [i, n];
  });
  return mieux;
}
