/** De quoi écrire des tests lisibles : une grille courte, des programmes ronds. */
import { categorieDe, numeroDe, parChaine } from "../api/chaines";
import {
  type CategorieId,
  type Chaine,
  type ChaineId,
  type Passage,
  type Seance,
} from "../api/types";

export const MIN = 60_000;
/** Le 18 juillet 2026, à 21 h 00 heure locale. */
export const NEUF_HEURES = new Date(2026, 6, 18, 21, 0).getTime();

export function passage(
  seq: number,
  debut_ms: number,
  minutes: number,
  p: Partial<Passage> = {},
): Passage {
  return {
    seq,
    chaine: "films",
    debut_ms,
    fin_ms: debut_ms + minutes * MIN,
    titre: `Programme ${seq}`,
    titre_original: null,
    sous_titre: null,
    saison: null,
    episode: null,
    annee: null,
    genres: [],
    resume: null,
    resume_langue: null,
    images: { fond: `/images/${seq}/fond`, affiche: null, logo: null },
    ...p,
  };
}

/** Des programmes qui se suivent sans trou, le premier à neuf heures du soir. */
export function grille(minutes: readonly number[], chaine: ChaineId = "films"): Passage[] {
  let t = NEUF_HEURES;
  return minutes.map((m, i) => {
    const p = passage(100 + i, t, m, { chaine });
    t += m * MIN;
    return p;
  });
}

const NOMS: Record<CategorieId, string> = {
  series: "Séries",
  animes: "Animés",
  "dessins-animes": "Dessins animés",
  films: "Films",
  spectacles: "Spectacles",
};

export const chaines = (minutes: readonly number[] = [60, 30, 90]): Record<ChaineId, Chaine> =>
  parChaine((id) => ({
    id,
    categorie: categorieDe(id),
    numero: numeroDe(id),
    nom: NOMS[categorieDe(id)],
    passages: grille(minutes, id),
    spectateurs: 0,
    fixe: null,
  }));

export const seance = (p: Passage, position_ms: number, s: Partial<Seance> = {}): Seance => ({
  jeton: `jeton-${p.seq}`,
  liste: `/flux/jeton-${p.seq}/liste.m3u8`,
  mode: "copie",
  passage: p,
  position_ms,
  duree_ms: p.fin_ms - p.debut_ms,
  audio: 1,
  audios: [{ index: 1, langue: "fr", nom: "Français" }],
  sous_titres: [],
  sous_titre_defaut: null,
  incruste: null,
  ...s,
});
