/** La lumière de l'heure qu'il est : ciel, soleil rasant, réverbères. Un soir d'été, d'un jour à l'autre. */
import { type Couleur } from "../api/types";
import { mele } from "./camera";

export interface Ciel {
  /** Le dégradé, du zénith au ras du toit, en sRGB 0-255. */
  couleurs: [Couleur, Couleur, Couleur];
  dome: number;
  soleil: number;
  lampes: number;
}

interface Moment {
  heure: number;
  couleurs: [string, string, string];
  dome: number;
  soleil: number;
  lampes: number;
}

const NUIT = {
  couleurs: ["#0c1a28", "#142a3a", "#2a3a44"] as [string, string, string],
  dome: 0.3,
  soleil: 0,
  lampes: 0.95,
};

/** Du matin au soir ; entre deux moments, on passe de l'un à l'autre. */
const MOMENTS: Moment[] = [
  { heure: 0, ...NUIT },
  { heure: 4.5, ...NUIT },
  { heure: 6.5, couleurs: ["#5f8fae", "#b9c2bd", "#f0c193"], dome: 1.3, soleil: 0.5, lampes: 0.1 },
  { heure: 12, couleurs: ["#4e93c4", "#8fbcd6", "#d5e2e2"], dome: 2.5, soleil: 1.5, lampes: 0 },
  { heure: 19, couleurs: ["#5592ba", "#a8bfc0", "#f1cf9c"], dome: 2, soleil: 2.1, lampes: 0.05 },
  {
    heure: 20.05,
    couleurs: ["#4d86ab", "#a0b2ad", "#f0b97f"],
    dome: 1.52,
    soleil: 1.8,
    lampes: 0.23,
  },
  {
    heure: 20.2,
    couleurs: ["#38657f", "#96aaa6", "#f0b67b"],
    dome: 1.45,
    soleil: 1.757,
    lampes: 0.256,
  },
  {
    heure: 20.75,
    couleurs: ["#325d79", "#9aa9a0", "#f0ab6c"],
    dome: 1.2,
    soleil: 1.6,
    lampes: 0.35,
  },
  {
    heure: 21.6,
    couleurs: ["#24506a", "#5f7a80", "#ec9a63"],
    dome: 0.95,
    soleil: 0.42,
    lampes: 0.65,
  },
  { heure: 22.4, couleurs: ["#17364a", "#3d5f6e", "#dc946a"], dome: 0.62, soleil: 0, lampes: 1.05 },
  { heure: 23.2, couleurs: ["#10273a", "#28485a", "#6d6660"], dome: 0.42, soleil: 0, lampes: 0.88 },
  { heure: 24, ...NUIT },
];

export const rvb = (hexa: string): Couleur => {
  const n = parseInt(hexa.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};

const melerCouleur = (a: string, b: string, t: number): Couleur => {
  const [A, B] = [rvb(a), rvb(b)];
  return [mele(A[0], B[0], t), mele(A[1], B[1], t), mele(A[2], B[2], t)];
};

/** Le ciel à un instant donné, à l'heure de l'appareil. */
export const ciel = (ms: number): Ciel => {
  const d = new Date(ms);
  const h = d.getHours() + d.getMinutes() / 60;
  const i = MOMENTS.findIndex((m) => m.heure > h);
  const A = MOMENTS[i - 1] ?? { heure: 0, ...NUIT };
  const B = MOMENTS[i] ?? A;
  const t = B.heure > A.heure ? (h - A.heure) / (B.heure - A.heure) : 0;
  return {
    couleurs: [
      melerCouleur(A.couleurs[0], B.couleurs[0], t),
      melerCouleur(A.couleurs[1], B.couleurs[1], t),
      melerCouleur(A.couleurs[2], B.couleurs[2], t),
    ],
    dome: mele(A.dome, B.dome, t),
    soleil: mele(A.soleil, B.soleil, t),
    lampes: mele(A.lampes, B.lampes, t),
  };
};

export const estJour = (c: Ciel): boolean => c.dome > 1.2;

export interface Ambiance {
  /** Le soleil donne sur la façade : la toile orange des Dessins animés demande un texte sombre. */
  soleil: boolean;
  /** Le ciel est clair : un texte posé dessus doit être sombre. */
  clair: boolean;
}

/** Mesuré sur la scène : au-delà, l'encre se lit mieux que la chaux sur la toile orange. */
const PLEIN_SOLEIL = 1.1;

/** Ce que les textes posés sur la scène doivent savoir de la lumière. Sur l'immeuble `fixe`, c'est son image qui la donne. */
export const ambiance = (ms: number, fixe: boolean): Ambiance => {
  const c = ciel(ms);
  const [r, v, b] = c.couleurs[0].map((x) => (x / 255) ** 2.2) as Couleur;
  return {
    soleil: fixe ? estJour(c) : c.soleil > PLEIN_SOLEIL,
    clair: 0.2126 * r + 0.7152 * v + 0.0722 * b > 0.175,
  };
};
