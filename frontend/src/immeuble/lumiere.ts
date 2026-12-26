/** La couleur de chaque lampe de la scène. Les cartes disent où tombe la lumière, ceci dit laquelle. */
import { CHAINES } from "../api/chaines";
import { type ChaineId, type Couleur } from "../api/types";
import { type Ciel, rvb } from "./ciel";

/** Une lumière, en valeurs linéaires. */
export type Lumiere = readonly [number, number, number];

const versLineaire = (v: number): number => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
export const lineaire = (c: Couleur): Lumiere => [
  versLineaire(c[0]),
  versLineaire(c[1]),
  versLineaire(c[2]),
];
const fois = (c: Lumiere, k: number): Lumiere => [c[0] * k, c[1] * k, c[2] * k];
const plus = (a: Lumiere, b: Lumiere): Lumiere => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

const CIEL = lineaire(rvb("#5488b8"));
const SOLEIL = lineaire(rvb("#ffa066"));
const LAMPES = lineaire(rvb("#ffa552"));

/** Une télé éclaire plus vif que son image moyenne, toujours un peu grise ; et jamais zéro : l'écran est allumé. */
export const lueurTele = (c: Lumiere, force: number): Lumiere => {
  const moyenne = (c[0] + c[1] + c[2]) / 3;
  const vive = (v: number): number => Math.max(moyenne + (v - moyenne) * 1.45, 0) * force + 0.03;
  return [vive(c[0]), vive(c[1]), vive(c[2])];
};

export interface Tele {
  lumiere: Lumiere;
  /** 1 au repos, davantage pour la fenêtre visée, moins pour les autres. */
  gain: number;
}

/** Les lampes de la façade, par nom de carte. */
export const eclairerFacade = (c: Ciel, tele: (id: ChaineId) => Tele): Record<string, Lumiere> => ({
  ciel: fois(CIEL, c.dome * 1.05),
  soleil: fois(SOLEIL, c.soleil * 3),
  lampes: fois(LAMPES, c.lampes),
  ...Object.fromEntries(CHAINES.map((id) => [id, lueurTele(tele(id).lumiere, 3 * tele(id).gain)])),
});

/**
 * Les lampes de la fenêtre de près. Le soleil y arrive par reflet : il
 * réchauffe le mur sans l'éclaircir, pour que les textes crème s'y lisent à midi comme à minuit.
 */
export const eclairerPres = (c: Ciel, tele: Lumiere): Record<string, Lumiere> => ({
  ciel: plus(fois(CIEL, Math.min(c.dome * 0.62, 0.5)), fois(SOLEIL, c.soleil * 0.27)),
  lampes: fois(LAMPES, c.lampes * 0.6),
  // une image toute blanche ne doit pas délaver le mur : plus elle est claire, moins on la suit
  tv: lueurTele(tele, 1.9 / (1 + 2.6 * (0.2 * tele[0] + 0.7 * tele[1] + 0.1 * tele[2]))),
});
