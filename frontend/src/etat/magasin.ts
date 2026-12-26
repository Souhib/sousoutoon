import { create } from "zustand";
import { categorieDe, CHAINES, jumelleDe, numeroDe, parChaine } from "../api/chaines";
import {
  type Chaine,
  type ChaineId,
  type Moi,
  type Passage,
  type Qualite,
  type Reglages,
  type Seance,
} from "../api/types";
import { type Vue } from "../immeuble/contrat";

/** Ce que fait l'écran en ce moment. */
export type EtatLecture =
  /** On attend une première image ; `depuis` sert à montrer la mire au bout d'un moment. */
  | { quoi: "ouverture"; depuis: number }
  | { quoi: "lecture" }
  /** L'image s'est arrêtée faute de données. */
  | { quoi: "cale"; depuis: number }
  /** Trop de monde : nouvel essai à `reprise` (heure locale). */
  | { quoi: "complet"; reprise: number }
  | { quoi: "panne" }
  /** En direct, l'image a fini avant l'heure annoncée : la dernière reste jusqu'au programme suivant. */
  | { quoi: "entracte" }
  /** Fin d'un programme en différé : deux choix, le premier se fait tout seul à `echeance`. */
  | { quoi: "fin"; echeance: number };

export interface Lecture {
  chaine: ChaineId;
  passage: Passage | null;
  /** Voulu par le spectateur : suivre l'antenne, ou voir ce programme-ci. */
  direct: boolean;
  enPause: boolean;
  etat: EtatLecture;
  seance: Seance | null;
  sousTitre: number | null;
}

/** Où l'on s'était arrêté sur une chaîne quittée en différé. */
export interface Reprise {
  seq: number;
  titre: string;
  position_ms: number;
  fin_ms: number;
}

export interface Annonce {
  texte: string;
  /** Change à chaque annonce, pour rejouer l'entrée même si le texte est identique. */
  cle: number;
}

export interface Etat {
  chaines: Record<ChaineId, Chaine> | null;
  connexion: boolean;
  interdit: boolean;
  moi: Moi | null;
  reglages: Reglages;
  qualite: Qualite;
  vue: Vue;
  /** La caméra est en chemin : d'une vue à l'autre, ou seulement d'une chaîne à l'autre. */
  route: "vue" | "chaine" | null;
  /** La dernière chaîne regardée, même revenu sur la façade. */
  chaine: ChaineId;
  lecture: Lecture | null;
  reprises: Partial<Record<ChaineId, Reprise>>;
  /** Commandes visibles pendant qu'on regarde. */
  commandes: boolean;
  panneau: "langue" | "reglages" | null;
  /** Le programme visé sur la corde de la suite. */
  vise: number | null;
  muet: boolean;
  /** Le navigateur a refusé le son : il faut un geste. */
  sonRefuse: boolean;
  pleinEcran: boolean;
  annonce: Annonce | null;
}

export const REGLAGES_NEUFS: Reglages = { langue: "vf", sous_titres: "auto", voyage: true };

export const etatInitial: Etat = {
  chaines: null,
  connexion: true,
  interdit: false,
  moi: null,
  reglages: REGLAGES_NEUFS,
  qualite: "auto",
  vue: "facade",
  route: null,
  chaine: "films",
  lecture: null,
  reprises: {},
  commandes: false,
  panneau: null,
  vise: null,
  muet: false,
  sonRefuse: false,
  pleinEcran: false,
  annonce: null,
};

export const useMagasin = create<Etat>()(() => etatInitial);

export const lire = useMagasin.getState;
export const ecrire = useMagasin.setState;

export function ecrireLecture(l: Partial<Lecture>): void {
  ecrire((e) => (e.lecture ? { lecture: { ...e.lecture, ...l } } : e));
}

/** Une chaîne inconnue de cette page vient d'un serveur plus récent qu'elle : on n'en fait rien. */
export function ecrireChaine(id: ChaineId, c: Partial<Chaine>): void {
  ecrire((e) =>
    e.chaines?.[id] ? { chaines: { ...e.chaines, [id]: { ...e.chaines[id], ...c } } } : e,
  );
}

/** Une fenêtre éteinte : on en connaît le nom, pas ce qui y passe. */
const eteinte = (id: ChaineId, nom: string): Chaine => ({
  id,
  categorie: categorieDe(id),
  numero: numeroDe(id),
  nom,
  passages: [],
  spectateurs: 0,
  fixe: null,
});

/**
 * Range les chaînes par identifiant. Celle qui manque garde ce qu'on savait d'elle, sinon sa fenêtre est éteinte : un
 * serveur qui n'en connaît que cinq, le temps d'une mise à jour, ne laisse pas toute la façade muette. Celles
 * que cette page ne connaît pas sont ignorées. `null` : il n'y a rien là-dedans.
 */
export function rangerChaines(
  liste: readonly Chaine[],
  avant: Record<ChaineId, Chaine> | null,
): Record<ChaineId, Chaine> | null {
  const par = new Map(liste.map((c) => [c.id, c]));
  if (!CHAINES.some((id) => par.has(id))) return null;
  return parChaine(
    (id) => par.get(id) ?? avant?.[id] ?? eteinte(id, par.get(jumelleDe(id))?.nom ?? ""),
  );
}
