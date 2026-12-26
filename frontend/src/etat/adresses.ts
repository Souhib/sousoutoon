import { CHAINES } from "../api/chaines";
import { type ChaineId } from "../api/types";
import { type Vue } from "../immeuble/contrat";

export type Adresse =
  { vue: "facade"; chaine: null } | { vue: "regarder" | "suite"; chaine: ChaineId };

export const FACADE: Adresse = { vue: "facade", chaine: null };

const PROFONDEUR: Record<Vue, number> = { facade: 0, regarder: 1, suite: 2 };
export const profondeur = (a: Adresse): number => PROFONDEUR[a.vue];

export const estChaine = (s: string | undefined): s is ChaineId => CHAINES.some((c) => c === s);

export function lireChemin(chemin: string): Adresse {
  const [, chaine, suite] = chemin.split("/");
  if (!estChaine(chaine)) return FACADE;
  return { vue: suite === "suite" ? "suite" : "regarder", chaine };
}

export function ecrireChemin(a: Adresse): string {
  if (a.vue === "facade") return "/";
  return a.vue === "suite" ? `/${a.chaine}/suite` : `/${a.chaine}`;
}

/** Les marches entre la façade et une adresse, pour que Retour recule d'un cran même par un lien. */
export function marches(a: Adresse): Adresse[] {
  if (a.vue === "facade") return [];
  if (a.vue === "regarder") return [FACADE];
  return [FACADE, { vue: "regarder", chaine: a.chaine }];
}

/**
 * L'historique du navigateur : une entrée par distance (façade, chaîne, suite), jamais une par
 * chaîne traversée, sinon Retour rejouerait tout le zapping.
 */
export class Historique {
  readonly #fenetre: Window;

  constructor(fenetre: Window, sur: (a: Adresse) => void) {
    this.#fenetre = fenetre;
    fenetre.addEventListener("popstate", () => {
      sur(this.ici());
    });
  }

  ici(): Adresse {
    return lireChemin(this.#fenetre.location.pathname);
  }

  /** Pose les marches qui manquent sous une adresse ouverte directement. */
  poser(): Adresse {
    const ici = this.ici();
    const h = this.#fenetre.history;
    if (typeof h.state === "number") return ici;
    const chemin = [...marches(ici), ici];
    chemin.forEach((a, i) => {
      if (i === 0) h.replaceState(0, "", ecrireChemin(a));
      else h.pushState(i, "", ecrireChemin(a));
    });
    return ici;
  }

  /** Va plus près (empile) ou à la même distance (remplace). */
  avancer(a: Adresse): void {
    const h = this.#fenetre.history;
    const de = profondeur(this.ici());
    const vers = profondeur(a);
    if (vers <= de) h.replaceState(vers, "", ecrireChemin(a));
    else
      for (const m of [...marches(a), a].slice(de + 1))
        h.pushState(profondeur(m), "", ecrireChemin(m));
  }

  /** Recule de `crans` marches ; la suite arrive par `popstate`. */
  reculer(crans: number): void {
    this.#fenetre.history.go(-crans);
  }
}
