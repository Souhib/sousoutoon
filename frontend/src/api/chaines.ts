/** Les dix chaînes, deux par catégorie. L'identifiant dit tout : un programme n'en porte pas plus. */
import { CATEGORIES, type CategorieId, type ChaineId } from "./types";

/** Les deux chaînes d'une catégorie, celle de gauche d'abord. */
export const paireDe = (c: CategorieId): [ChaineId, ChaineId] => [c, `${c}-2`];

export const CHAINES: readonly ChaineId[] = CATEGORIES.flatMap(paireDe);

export const categorieDe = (id: ChaineId): CategorieId => id.replace(/-2$/, "") as CategorieId;

export const numeroDe = (id: ChaineId): 1 | 2 => (id === categorieDe(id) ? 1 : 2);

/** L'autre fenêtre sous le même store. */
export const jumelleDe = (id: ChaineId): ChaineId => {
  const [une, deux] = paireDe(categorieDe(id));
  return id === une ? deux : une;
};

export const parChaine = <T>(f: (id: ChaineId) => T): Record<ChaineId, T> =>
  Object.fromEntries(CHAINES.map((id) => [id, f(id)])) as Record<ChaineId, T>;

export const parCategorie = <T>(f: (c: CategorieId) => T): Record<CategorieId, T> =>
  Object.fromEntries(CATEGORIES.map((c) => [c, f(c)])) as Record<CategorieId, T>;
