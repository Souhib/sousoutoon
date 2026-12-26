/** Où tombe chaque chose à l'écran, pour ce qui se pose sur la scène ou derrière elle. */
import { categorieDe, numeroDe, parCategorie, parChaine } from "../api/chaines";
import { CATEGORIES, type CategorieId, type ChaineId } from "../api/types";
import { cadrer, type Ecran, projeter, repos } from "./camera";
import { type Cadre, type Lieux, type Repos } from "./contrat";
import { type Disposition } from "./disposition";
import { type Facade } from "./mondes";
import { type Position } from "./voyage";

/** L'image d'une chaîne, exactement en 16:9 : elle déborde d'un cheveu sous le montant de la fenêtre. */
export const imageDe = (f: Facade, p: Position, chaine: ChaineId): Cadre => {
  const r = projeter(f.fenetres[chaine].image, p.camera);
  return { ...r, h: (r.l * 9) / 16 };
};

/** La façade au repos, en haut de sa course. */
export const reposer = (f: Facade, e: Ecran): Repos => {
  const camera = repos(f, e);
  return {
    echelle: camera.k,
    toit: f.horizon.toit * camera.k + camera.y,
    stores: parCategorie((c) => projeter(f.stores[c], camera)),
    fenetres: parChaine((id) => {
      const { image, panneau } = f.fenetres[id];
      return { image: projeter(image, camera), panneau: projeter(panneau, camera) };
    }),
  };
};

/**
 * Ce que couvre le bouton d'une chaîne : sa toile, sa fenêtre, et sa moitié du store commun. Les deux se rejoignent au
 * milieu du nom : c'est là qu'on vise, il ne faut pas y tomber entre les deux.
 */
export const priseDe = (r: Repos, id: ChaineId): Cadre => {
  const { panneau } = r.fenetres[id];
  const store = r.stores[categorieDe(id)];
  const milieu = store.x + store.l / 2;
  const [x, bout] = numeroDe(id) === 1 ? [panneau.x, milieu] : [milieu, panneau.x + panneau.l];
  const y = store.y - store.h * 0.4;
  return { x, y, l: bout - x, h: panneau.y + panneau.h - y };
};

/** Les stores dans l'ordre où l'œil les trouve : étage par étage, chacun de gauche à droite. */
export const parEtages = ({ stores, fenetres }: Facade): CategorieId[] => {
  const etages: CategorieId[][] = [];
  let bas = -Infinity;
  for (const c of [...CATEGORIES].sort((a, b) => stores[a].y - stores[b].y)) {
    if (stores[c].y > bas) {
      const { panneau } = fenetres[c];
      bas = panneau.y + panneau.h;
      etages.push([]);
    }
    etages.at(-1)?.push(c);
  }
  return etages.flatMap((e) => e.sort((a, b) => stores[a].x - stores[b].x));
};

export interface Vu {
  facade: Facade;
  disposition: Disposition;
  ecran: Ecran;
  repos: Repos;
  position: Position;
  /** Le cadre du film à l'arrivée. */
  film: Cadre;
  montrerPres: boolean;
  /** 1 = tout est couvert de nuit. */
  rideau: number;
}

export const situer = (v: Vu): Lieux => {
  const { facade: f, disposition: d, position: p } = v;
  const depart = repos(f, v.ecran);
  const echelle = p.camera.k / depart.k;
  const pres = cadrer(d.image, imageDe(f, p, p.pres.chaine));
  const clair = (1 - p.effacement) * (1 - v.rideau);
  return {
    facade: {
      repos: v.repos,
      x: p.camera.x - depart.x * echelle,
      y: p.camera.y - depart.y * echelle,
      echelle,
      opacite: (1 - p.pres.opacite) * clair,
    },
    images: parChaine((id) => imageDe(f, p, id)),
    pres: v.montrerPres
      ? {
          image: projeter(d.image, pres),
          volet: projeter(d.volet, pres),
          corde: projeter(d.corde, pres),
          // devant une autre chaîne, c'est la fenêtre qu'on quitte : ses textes ne sont déjà plus là
          opacite: p.pres.chaine === p.chaine ? p.pres.opacite * clair : 0,
        }
      : null,
    ecran: v.film,
    avancee: p.avancee,
  };
};
