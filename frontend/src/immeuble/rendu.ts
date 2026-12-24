/** Ce que le moteur demande à un peintre : WebGL (`rendu-webgl.ts`) ou l'image fixe (`rendu-fixe.ts`). */
import { type ChaineId } from "../api/types";
import { type Camera, type Ecran, mele, rampe } from "./camera";
import { type Ciel } from "./ciel";
import { type Disposition } from "./disposition";
import { type Lumiere } from "./lumiere";
import { type Facade, type Monde, type Pres } from "./mondes";

export interface FenetrePeinte {
  /** 0 = image précédente, 1 = image actuelle. */
  fondu: number;
  /** 1 = la fenêtre est un trou dans la toile : on y voit la vidéo posée derrière. */
  ouverture: number;
  /** Assombrit l'image des fenêtres qu'on ne vise pas. */
  ombre: number;
  /** 0 = vue de la rue, 1 = l'image remplit l'écran. */
  approche: number;
}

/** L'image d'une télé, entière dans du 16:9, avec ses bandes noires si elle en a. */
export interface Vignette {
  toile: HTMLCanvasElement;
  /** De combien l'agrandir pour qu'elle remplisse la fenêtre, 1 si elle est déjà en 16:9. */
  serrage: number;
}

/** De la rue, l'image remplit sa fenêtre ; en approchant, elle prend le cadrage exact de la vidéo. */
export const serrer = (serrage: number, approche: number): number =>
  mele(serrage, 1, rampe(0.1, 0.6, approche));

/** Tout ce qu'il faut pour peindre une image, et rien qui survive d'une image à l'autre. */
export interface Tableau {
  ecran: Ecran;
  /** Points de la toile par pixel de l'écran. */
  densite: number;
  ciel: Ciel;
  facade: {
    monde: Facade;
    camera: Camera;
    lampes: Record<string, Lumiere>;
    fenetres: Record<ChaineId, FenetrePeinte>;
  } | null;
  pres: {
    monde: Pres;
    camera: Camera;
    disposition: Disposition;
    lampes: Record<string, Lumiere>;
    opacite: number;
  } | null;
  /** Efface toute la toile : à 1, il ne reste que ce qui est derrière. */
  effacement: number;
  /** Couvre tout de nuit, vidéo comprise : les fondus sans voyage. */
  rideau: number;
}

export interface Peintre {
  /** Charge un décor ; sans effet s'il est déjà là. */
  charger(monde: Monde): Promise<void>;
  estPret(monde: Monde): boolean;
  liberer(monde: Monde): void;
  /** Pose une image dans une fenêtre ; celle d'avant sert au fondu. `null` : plus d'image du tout. */
  vignette(chaine: ChaineId, image: Vignette | null): void;
  /** Donne la bande du canapé, déjà peinte. */
  gens(chaine: ChaineId, bande: HTMLCanvasElement): void;
  peindre(tableau: Tableau): void;
  /** Rend la mémoire de la toile elle-même. */
  replier(): void;
  detruire(): void;
}
