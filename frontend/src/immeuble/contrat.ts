/**
 * Ce que le reste du site sait de la façade. Le moteur (WebGL, caméra, lumière) vit derrière ; le
 * lecteur, la corde et les textes vivent devant. Aucun des deux ne lit l'état interne de l'autre.
 */
import { type CategorieId, type ChaineId, type Couleur } from "../api/types";

export type Vue = "facade" | "suite" | "regarder";

/** Un rectangle à l'écran, en pixels CSS. */
export interface Cadre {
  x: number;
  y: number;
  l: number;
  h: number;
}

/** Une fenêtre de la façade, au repos. */
export interface LieuChaine {
  /** Où tombe l'image de la télé. */
  image: Cadre;
  /** La toile du balcon, où s'écrivent titre et horaire. */
  panneau: Cadre;
}

/** La façade au repos, en haut de sa course. */
export interface Repos {
  /** Pixels d'écran par unité de scène. */
  echelle: number;
  /** Le bord du toit : au-dessus, le ciel. */
  toit: number;
  /** Le lambrequin de chaque store, où s'écrit le nom de la catégorie, au-dessus de ses deux fenêtres. */
  stores: Record<CategorieId, Cadre>;
  fenetres: Record<ChaineId, LieuChaine>;
}

/** Position de tout ce qui se pose sur la scène ou derrière elle, à chaque image pendant un voyage. */
export interface Lieux {
  facade: {
    /** Le même objet tant que l'écran garde sa taille. */
    repos: Repos;
    /** Ce que la caméra en fait : un point `p` du repos se voit en `p × echelle + (x, y)`. */
    x: number;
    y: number;
    echelle: number;
    /** 0 quand la fenêtre de près, le film ou la nuit la couvre : ses textes s'éteignent avec elle. */
    opacite: number;
  };
  /** Où tombe l'image de chaque télé, exactement en 16:9 : la vidéo se pose là, derrière la toile. */
  images: Record<ChaineId, Cadre>;
  /** La fenêtre de près (vue « suite ») : l'image, le volet, la corde. `null` hors de cette vue. */
  pres: { image: Cadre; volet: Cadre; corde: Cadre; opacite: number } | null;
  /** Le cadre du film une fois le voyage fini : ce qui se cale dessus ne bouge pas en route. */
  ecran: Cadre;
  /** 0 = façade, 1 = près du film. */
  avancee: number;
}

export interface EtatTele {
  /** Image fixe montrée dans la fenêtre ; le moteur fait le fondu avec la précédente. */
  image: string | null;
  couleur: Couleur | null;
  /** Nombre de têtes sur le canapé, déjà borné à six par l'appelant. */
  tetes: number;
}

export interface OptionsVoyage {
  /** Pas de mouvement : fondu bref. */
  sansVoyage?: boolean;
}

export interface Immeuble {
  /** Se règle une fois les premières textures prêtes. Rejette si WebGL manque : prendre le repli. */
  readonly pret: Promise<void>;
  /** `true` pour la composition verticale (téléphone debout). */
  readonly debout: boolean;
  /**
   * `true` quand on ne voit qu'une image de l'immeuble, de jour ou de nuit, dont la lumière ne suit pas l'heure :
   * sans WebGL, ou le temps que son contexte revienne.
   */
  readonly fixe: boolean;
  /**
   * Va vers une vue. Un nouvel appel pendant un voyage repart de la position actuelle. La promesse
   * se règle à l'arrivée ; elle rend `false` si un autre voyage l'a remplacée.
   */
  aller(vue: Vue, chaine: ChaineId | null, options?: OptionsVoyage): Promise<boolean>;
  /** Termine aussitôt le mouvement en cours (n'importe quel geste pendant l'arrivée). */
  terminer(): void;
  /** Fenêtre éclairée par le survol ou le focus ; les autres baissent. */
  viser(chaine: ChaineId | null): void;
  tele(chaine: ChaineId, etat: Partial<EtatTele>): void;
  /** Couleur instantanée de la vidéo qui joue, pour éclairer le crépi en vue « suite ». */
  lueur(couleur: Couleur | null): void;
  /** Appelé à chaque changement de géométrie. Rend la fonction de désabonnement. */
  surLieux(f: (lieux: Lieux) => void): () => void;
  lieux(): Lieux;
  /** Libère la mémoire graphique de la façade pendant une longue lecture ; revient seul à `aller`. */
  reposer(): void;
  detruire(): void;
}

export interface OptionsImmeuble {
  /** L'heure du serveur, pour le ciel, le soleil et les réverbères. */
  maintenant: () => number;
  /** Le défilement vertical de la façade sur téléphone est piloté par cet élément. */
  defileur: HTMLElement;
}

export type CreerImmeuble = (toile: HTMLCanvasElement, options: OptionsImmeuble) => Immeuble;
