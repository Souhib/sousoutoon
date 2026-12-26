/**
 * Les gens vus de dos, sur le canapé : une tête par personne présente. Repère : la fenêtre fait 160 par 90.
 * Tout tient dans son quart bas, pour ne cacher ni visage ni sous-titre.
 */
import { type ChaineId } from "../api/types";
import { borne, mele } from "./camera";

export const FENETRE = { l: 160, h: 90 };
/** Hauteur du canapé et des têtes. Le quart de la fenêtre ferait 22,5. */
const GRANDE = 21;
/** Dans une petite fenêtre, l'image est déjà à l'étroit : les gens y sont plus petits. `largeur` en unités de scène. */
export const hauteurPour = (largeur: number): number => (largeur < 230 ? 17.5 : GRANDE);
/** La bande peinte : un peu plus haute que les têtes, et elle passe sous l'appui de la fenêtre. */
export const BANDE = { haut: 25, sous: 2 };

/** Contours tracés à la main dans un carré de 100 par 110, les épaules en bas. */
const TETES = {
  court:
    "M50 7C66 7 75 18 74.5 34c2.5-1 4 1 3.5 5s-2.5 7-5 7c-1.5 7-5 12-9 15.5-.7 6 1 9.5 8 12C88 79 97 88 99 112H1c2-24 11-33 27-38.5 7-2.5 8.7-6 8-12-4-3.5-7.5-8.5-9-15.5-2.5 0-4.5-3-5-7s1-6 3.5-5C25 18 34 7 50 7z",
  foulard:
    "M50 4c20 0 29 16 27 36-1 15 1 25 11 35 7 8 10 21 11 37H1c1-16 4-29 11-37 10-10 12-20 11-35C21 20 30 4 50 4z",
  boucles:
    "M50 3c5-2 11 0 14 4 6 0 11 4 12 10 5 3 7 9 5 14 3 5 2 11-2 15 0 6-4 11-10 12-1 3-3 5-6 6 0 5 2 8 9 10 16 5 25 14 27 38H1c2-24 11-33 27-38 7-2 9-5 9-10-3-1-5-3-6-6-6-1-10-6-10-12-4-4-5-10-2-15-2-5 0-11 5-14 1-6 6-10 12-10 3-4 9-6 14-4z",
  chignon:
    "M50 0c7 0 12 5 12 11 0 2-.5 4-1.5 5.5C70 20 75 28 74 40c0 10-5 18-10 22-.7 6 1 9 8 11.5C88 79 97 88 99 112H1c2-24 11-33 27-38.5 7-2.5 8.7-5.5 8-11.5-5-4-10-12-10-22-1-12 4-20 13.500-23.5C38.500 15 38 13 38 11 38 5 43 0 50 0z",
  casquette:
    "M50 8c15 0 24 9 25 23 .5 3 .5 6 0 8 2 0 3 2 2.5 5-.5 4-2.500 6-5 6-1.500 5-4.500 9-8.500 12-.7 6 1 9 8 11.500C88 79 97 88 99 112H1c2-24 11-33 27-38.500 7-2.500 8.700-5.500 8-11.500-4-3-7-7-8.500-12-2.500 0-4.500-2-5-6-.5-3 .5-5 2.500-5-.5-2-.5-5 0-8C26 17 35 8 50 8z",
};
type Tete = keyof typeof TETES;

/** Sur chaque canapé, qui s'assoit dans quel ordre : silhouette, taille, inclinaison. */
const HABITUES: Record<ChaineId, { centre: number; tetes: [Tete, number, number][] }> = {
  series: {
    centre: 64,
    tetes: [
      ["foulard", 1, 3],
      ["court", 0.98, -5],
      ["chignon", 0.94, 4],
      ["casquette", 1, -3],
      ["boucles", 0.96, 5],
      ["court", 0.9, 2],
    ],
  },
  "series-2": {
    centre: 98,
    tetes: [
      ["casquette", 0.98, -4],
      ["chignon", 0.96, 5],
      ["court", 1, 3],
      ["foulard", 0.97, -5],
      ["court", 0.92, 4],
      ["boucles", 1, -2],
    ],
  },
  animes: {
    centre: 97,
    tetes: [
      ["boucles", 1, 4],
      ["casquette", 0.96, -5],
      ["court", 0.92, 3],
      ["chignon", 0.95, -4],
      ["foulard", 1, 2],
      ["court", 0.98, -3],
    ],
  },
  "animes-2": {
    centre: 60,
    tetes: [
      ["court", 0.95, 5],
      ["boucles", 0.97, -4],
      ["casquette", 1, 3],
      ["court", 0.9, -6],
      ["chignon", 0.96, 4],
      ["foulard", 0.98, -3],
    ],
  },
  "dessins-animes": {
    centre: 62,
    tetes: [
      ["chignon", 1, 5],
      ["casquette", 0.78, -7],
      ["boucles", 0.74, 6],
      ["court", 1, -3],
      ["court", 0.72, 5],
      ["foulard", 0.97, -4],
    ],
  },
  "dessins-animes-2": {
    centre: 99,
    tetes: [
      ["casquette", 0.76, 6],
      ["foulard", 1, -4],
      ["court", 0.73, -6],
      ["chignon", 0.97, 4],
      ["boucles", 0.75, 5],
      ["court", 1, -3],
    ],
  },
  films: {
    centre: 56,
    tetes: [
      ["court", 0.97, 5],
      ["chignon", 0.94, -6],
      ["casquette", 1, 2],
      ["foulard", 0.98, -4],
      ["boucles", 0.95, 4],
      ["court", 0.92, -3],
    ],
  },
  "films-2": {
    centre: 102,
    tetes: [
      ["boucles", 0.97, -5],
      ["court", 1, 4],
      ["foulard", 0.96, 3],
      ["court", 0.94, -4],
      ["chignon", 0.98, 5],
      ["casquette", 0.95, -2],
    ],
  },
  spectacles: {
    centre: 60,
    tetes: [
      ["foulard", 1, -3],
      ["court", 0.97, 4],
      ["boucles", 0.96, -5],
      ["chignon", 0.95, 5],
      ["casquette", 0.97, -4],
      ["court", 0.94, 3],
    ],
  },
  "spectacles-2": {
    centre: 101,
    tetes: [
      ["chignon", 0.98, 4],
      ["boucles", 1, -3],
      ["court", 0.96, 5],
      ["casquette", 0.94, -4],
      ["foulard", 0.98, 3],
      ["court", 0.92, -5],
    ],
  },
};

const ECHELLE = 0.172;
const DOSSIER = 10.5;
const ASSISE = 13.5;
const largeurPour = (n: number): number => Math.max(58, n * ASSISE + 22);

interface Assis {
  forme: Tete;
  taille: number;
  penche: number;
  x: number;
  /** 0 derrière le dossier, 1 assis. */
  leve: number;
}

/** Un canapé et ses gens. On s'y assoit et on s'en lève sans apparaître d'un coup. */
export class Canape {
  private assis: Assis[] = [];
  private combien = 0;
  private largeur = largeurPour(0);
  hauteur = GRANDE;

  private readonly chaine: ChaineId;

  constructor(chaine: ChaineId) {
    this.chaine = chaine;
  }

  asseoir(n: number): void {
    this.combien = borne(Math.round(n), 0, 6);
    const { tetes } = HABITUES[this.chaine];
    for (let i = this.assis.length; i < this.combien; i++) {
      const [forme, taille, penche] = tetes[i] ?? ["court", 1, 0];
      this.assis.push({ forme, taille, penche, x: this.place(i), leve: 0 });
    }
  }

  /** Fait passer le temps ; vrai tant que quelqu'un bouge. */
  avancer(ms: number): boolean {
    const t = 1 - Math.exp(-ms / 110);
    const reste = largeurPour(this.combien) - this.largeur;
    this.largeur += reste * t;
    let bouge = Math.abs(reste) > 0.05;
    for (const [i, a] of this.assis.entries()) {
      const but = i < this.combien ? 1 : 0;
      const dx = i < this.combien ? this.place(i) - a.x : 0;
      a.x += dx * t;
      a.leve += (but - a.leve) * t;
      if (Math.abs(but - a.leve) > 0.004 || Math.abs(dx) > 0.05) bouge = true;
      else a.leve = but;
    }
    this.assis = this.assis.filter((a, i) => i < this.combien || a.leve > 0);
    return bouge;
  }

  /** Peint la bande du bas de la fenêtre, étirée sur toute la toile. */
  peindre(c: CanvasRenderingContext2D): void {
    const { width: l, height: h } = c.canvas;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, l, h);
    // origine : le milieu du canapé, au bas de la fenêtre ; les hauteurs montent en négatif
    const e = this.hauteur / GRANDE;
    const u = l / FENETRE.l;
    c.setTransform(u * e, 0, 0, u * e, this.centre() * u, BANDE.haut * u);
    c.lineWidth = 2.2;
    c.strokeStyle = "rgb(255 233 200 / 0.24)";
    c.fillStyle = "#0c0a0f";
    for (const a of this.assis) {
      const s = ECHELLE * a.taille;
      c.save();
      c.translate(a.x, 14 * (1 - a.leve) - 2);
      c.rotate((a.penche * Math.PI) / 180);
      c.scale(s, s);
      c.translate(-50, -110);
      const contour = new Path2D(TETES[a.forme]);
      c.fill(contour);
      c.stroke(contour);
      c.restore();
    }
    this.peindreCanape(c);
  }

  private peindreCanape(c: CanvasRenderingContext2D): void {
    const d = this.largeur / 2;
    c.beginPath();
    c.moveTo(-d, 4);
    c.roundRect(-d, -8.4, 9, 14, [3.6, 3.2, 0, 0]);
    c.roundRect(d - 9, -8.4, 9, 14, [3.2, 3.6, 0, 0]);
    c.roundRect(-d + 7, -DOSSIER, d - 6.6, 16, [3.4, 1.6, 0, 0]);
    c.roundRect(-0.4, -DOSSIER, d - 6.6, 16, [1.6, 3.4, 0, 0]);
    c.fill();
  }

  private place(i: number): number {
    // de légers écarts : personne ne s'assoit au cordeau
    const ecart = [0.9, -1.1, 0.4, -0.6, 1.2, -0.3][i] ?? 0;
    return (i - (Math.max(1, this.combien) - 1) / 2) * ASSISE + ecart * 1.4;
  }

  private centre(): number {
    const d = (this.largeur / 2) * (this.hauteur / GRANDE);
    return borne(HABITUES[this.chaine].centre, d + 5, FENETRE.l - d - 5);
  }
}

/** En approchant, on passe au-dessus du canapé : les têtes grandissent, glissent vers le bas, s'effacent. */
export const enjamber = (
  approche: number,
): { opacite: number; echelle: number; baisse: number } => ({
  opacite: 1 - borne(approche * 1.6 - 0.6, 0, 1),
  echelle: mele(1, 1.3, approche),
  baisse: approche * approche * 0.34,
});
