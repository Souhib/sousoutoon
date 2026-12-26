/** Le contrat de `docs/api.md`, mot pour mot. Toute modification se fait des deux côtés. */

/** Une catégorie est une bibliothèque ; une chaîne, une antenne. Chaque catégorie en a deux : la première porte son nom. */
export const CATEGORIES = ["series", "animes", "dessins-animes", "films", "spectacles"] as const;
export type CategorieId = (typeof CATEGORIES)[number];
export type ChaineId = CategorieId | `${CategorieId}-2`;

export interface Passage {
  seq: number;
  chaine: ChaineId;
  debut_ms: number;
  fin_ms: number;
  titre: string;
  titre_original: string | null;
  sous_titre: string | null;
  /** 0 pour un hors-série : voir `quoi`, dans temps/mots.ts. */
  saison: number | null;
  episode: number | null;
  annee: number | null;
  genres: string[];
  resume: string | null;
  resume_langue: "fr" | "en" | null;
  images: { fond: string | null; affiche: string | null; logo: string | null };
}

export type Couleur = [number, number, number];
export interface Fixe {
  url: string;
  prise_ms: number;
  couleur: Couleur;
}

export interface Chaine {
  id: ChaineId;
  categorie: CategorieId;
  /** Son rang dans la catégorie. */
  numero: 1 | 2;
  /** Celui de la catégorie, « Séries » pour les deux : `nomNumerote` les distingue. */
  nom: string;
  /** Le premier passe en ce moment, les suivants attendent. */
  passages: Passage[];
  spectateurs: number;
  fixe: Fixe | null;
}

export interface Antenne {
  maintenant_ms: number;
  version: number;
  chaines: Chaine[];
}

export interface Reglages {
  langue: "vf" | "vo";
  sous_titres: "auto" | "toujours" | "jamais";
  voyage: boolean;
}

export interface Moi {
  id: string;
  prenom: string;
  nom: string;
  admin: boolean;
  reglages: Reglages;
}

export interface Piste {
  index: number;
  langue: string | null;
  nom: string;
}

export interface SousTitre extends Piste {
  genre: "texte" | "image";
  force: boolean;
  url: string | null;
}

export type CodecEnPlus = "hevc8" | "hevc10" | "av1" | "av1_10";
export type Qualite = "auto" | "1080" | "720" | "480";

export interface DemandeSeance {
  chaine: ChaineId;
  seq: number | null;
  position_ms: number | null;
  codecs: CodecEnPlus[];
  qualite: Qualite;
  audio: number | null;
  incruste: number | null;
}

export interface Seance {
  jeton: string;
  liste: string;
  mode: "copie" | "repli";
  passage: Passage;
  position_ms: number;
  duree_ms: number;
  audio: number | null;
  audios: Piste[];
  sous_titres: SousTitre[];
  sous_titre_defaut: number | null;
  incruste: number | null;
}

export type CodeErreur =
  "inconnu" | "pas_encore" | "complet" | "illisible" | "invalide" | "interdit" | "interne";
export interface Probleme {
  status: number;
  code: CodeErreur;
  detail: string;
}
