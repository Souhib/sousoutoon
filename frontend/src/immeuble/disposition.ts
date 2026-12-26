/**
 * La fenêtre de près, ajustée à l'écran. Son décor est peint d'avance ; seul le volet s'étire, dans la partie
 * de ses planches où rien ne le trahit. C'est lui qui prend ou qui rend la place.
 */
import { borne, type Camera, type Ecran, estCouche, estDebout, repos } from "./camera";
import { type Cadre } from "./contrat";
import { type Pres } from "./mondes";

/** Entre `debut` et `fin`, la peinture s'étire jusqu'à `finVoulue` ; au-delà, elle suit. */
export interface Pli {
  debut: number;
  fin: number;
  finVoulue: number;
}

export interface Disposition {
  camera: Camera;
  pliX: Pli;
  pliY: Pli;
  /** En unités de scène, pli compris. */
  image: Cadre;
  volet: Cadre;
  corde: Cadre;
}

/** Ferrures et traverses du volet : on ne les déforme pas. */
const BORD = 60;
const BORD_DEBOUT = 24;

const plat = (debut: number, longueur: number, bord: number, ajout = 0): Pli => {
  const fin = debut + longueur - bord;
  return { debut: debut + bord, fin, finVoulue: fin + ajout };
};

/** Une bande de l'écran du téléphone, en pixels : le moins, le mieux, le plus. */
interface Bande {
  min: number;
  ideal: number;
  max: number;
}

/** Partage une hauteur : d'abord le nécessaire, puis l'idéal, puis le superflu, chacun à proportion. */
export const partager = (hauteur: number, bandes: Bande[]): number[] => {
  const somme = (f: (b: Bande) => number): number => bandes.reduce((s, b) => s + f(b), 0);
  const min = somme((b) => b.min);
  const ideal = somme((b) => b.ideal);
  const max = somme((b) => b.max);
  if (hauteur <= ideal) {
    const t = borne((hauteur - min) / (ideal - min), 0, 1);
    return bandes.map((b) => b.min + (b.ideal - b.min) * t);
  }
  const t = borne((hauteur - ideal) / (max - ideal), 0, 1);
  return bandes.map((b) => b.ideal + (b.max - b.ideal) * t);
};

const debout = (m: Pres, e: Ecran): Disposition => {
  const k = e.l / m.l;
  const appui = (m.volet.y - m.image.y - m.image.h) * k;
  // Les stores du lecteur, puis le film d'un bord à l'autre, le volet des commandes, et le linge.
  const [haut = 0, volet = 0, brin = 0] = partager(e.h - m.image.h * k - appui, [
    { min: 70, ideal: 94, max: 112 },
    { min: 232, ideal: 256, max: 330 },
    { min: 26, ideal: 48, max: 56 },
    { min: 92, ideal: 206, max: 300 },
  ]);
  const camera = { k, x: 0, y: haut - m.image.y * k };
  const bas = m.volet.y + volet / k;
  const y = bas + brin / k;
  return {
    camera,
    pliX: plat(0, m.l, 0),
    pliY: plat(m.volet.y, m.volet.h, BORD_DEBOUT, volet / k - m.volet.h),
    image: m.image,
    volet: { ...m.volet, h: volet / k },
    corde: { ...m.corde, y, h: Math.max(0, (e.h - camera.y) / k - y) },
  };
};

export const disposer = (m: Pres, e: Ecran): Disposition => {
  if (estDebout(e)) return debout(m, e);
  // Téléphone couché : le décor tient en hauteur, la largeur en trop va au volet, qui porte les textes.
  const couche = estCouche(e);
  const k = couche ? e.h / m.h : repos(m, e).k;
  const ajout = couche ? borne(e.l / k - m.l - 40, 0, m.volet.l * 1.2) : 0;
  const camera = couche ? { k, x: (e.l - (m.l + ajout) * k) / 2, y: 0 } : repos(m, e);
  return {
    camera,
    pliX: plat(m.volet.x, m.volet.l, BORD, ajout),
    pliY: plat(0, m.h, 0),
    image: m.image,
    volet: { ...m.volet, l: m.volet.l + ajout },
    corde: { ...m.corde, l: m.corde.l + ajout },
  };
};
