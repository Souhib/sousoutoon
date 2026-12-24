/** Où pend chaque drap sur la corde de la suite. */
import { type Passage } from "../api/types";
import { fleche, type Poids } from "../corde/fil";
import { duree } from "../temps/grille";

/** Grand drap, drap carré, ou serviette (deux plis différents). */
export type Forme = "l1" | "l2" | "p1" | "p2";

/** Largeur pour une hauteur de 1. Un grand drap est presque un écran : l'image n'y perd pas ses bords. */
export const PROPORTIONS: Record<Forme, number> = { l1: 1.62, l2: 1.32, p1: 0.62, p2: 0.62 };

/** Où sont les pinces, en fraction de la largeur : aux points hauts du tissu peint. */
export const PINCES: Record<Forme, readonly number[]> = {
  l1: [0.045, 0.36, 0.665, 0.945],
  l2: [0.045, 0.5, 0.95],
  p1: [0.07, 0.93],
  p2: [0.07, 0.93],
};

const MIN = 60_000;

/** Un programme long donne un grand drap ; un court, ou un qui n'a qu'une affiche, une serviette. */
export function forme(p: Passage): Forme {
  const serviette = p.seq % 2 === 0 ? "p1" : "p2";
  if (!p.images.fond && p.images.affiche) return serviette;
  const d = duree(p);
  if (d < 30 * MIN) return serviette;
  return d < 62 * MIN ? "l2" : "l1";
}

export interface Etendu {
  x: number;
  y: number;
  l: number;
  forme: Forme;
  /** Inclinaison, en radians : le drap suit la pente de la corde. */
  angle: number;
}

export interface Linge {
  largeur: number;
  creux: number;
  poids: Poids[];
  draps: Etendu[];
}

export interface Cotes {
  /** Hauteur d'un drap. */
  h: number;
  /** Place gardée sous le drap pour son heure et son titre. */
  dit: number;
  /** Entre deux draps. */
  ecart: number;
  /** Avant le premier et après le dernier. */
  marge: number;
  /** La corde va au moins d'un bord à l'autre. */
  largeurMin: number;
  /** Hauteur de la corde à ses extrémités. */
  haut: number;
  creux: number;
  /** Poids d'un drap par pixel de largeur. */
  lourd: number;
  /** Largeur minimale : l'heure et le titre doivent tenir dessous. */
  lMin: number;
}

export function etendre(passages: readonly Passage[], c: Cotes): Linge {
  let x = c.marge;
  const poses = passages.map((p) => {
    const f = forme(p);
    const l = c.h * PROPORTIONS[f];
    // Une serviette étroite garde autour d'elle la place de son titre.
    const place = Math.max(l, c.lMin);
    const pose = { x: x + (place - l) / 2, l, forme: f };
    x += place + c.ecart;
    return pose;
  });
  const largeur = Math.max(c.largeurMin, x - c.ecart + c.marge);
  // Une corde plus longue que l'écran est mieux tendue : sinon onze draps la feraient traîner par terre.
  const tendue = c.largeurMin / largeur || 1;
  const poids = poses.map((d) => ({
    a: (d.x + d.l / 2) / largeur,
    p: d.l * c.lourd * tendue ** 2,
  }));
  const y = (u: number) => c.haut + fleche(u, c.creux, poids);
  return {
    largeur,
    creux: c.creux,
    poids,
    draps: poses.map((d) => {
      const [g, dr] = [y((d.x + 8) / largeur), y((d.x + d.l - 8) / largeur)];
      return { ...d, y: (g + dr) / 2 - 3, angle: Math.atan2(dr - g, d.l) };
    }),
  };
}
