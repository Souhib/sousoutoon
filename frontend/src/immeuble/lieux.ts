/** Où tombe chaque chose à l'écran, pour ce qui se pose sur la scène ou derrière elle. */
import { type ChaineId } from "../api/types";
import { cadrer, type Ecran, projeter, repos } from "./camera";
import { type Cadre, type LieuChaine, type Lieux } from "./contrat";
import { type Disposition } from "./disposition";
import { type Facade, parChaine } from "./mondes";
import { type Position } from "./voyage";

/** L'image d'une chaîne, exactement en 16:9 : elle déborde d'un cheveu sous le montant de la fenêtre. */
export const imageDe = (f: Facade, p: Position, chaine: ChaineId): Cadre => {
  const r = projeter(f.fenetres[chaine].image, p.camera);
  return { ...r, h: (r.l * 9) / 16 };
};

/** Les fenêtres au repos, en haut de la course. */
export const reposer = (f: Facade, e: Ecran): Record<ChaineId, LieuChaine> => {
  const camera = repos(f, e);
  return parChaine((id) => {
    const { image, store, panneau } = f.fenetres[id];
    return {
      image: projeter(image, camera),
      store: projeter(store, camera),
      panneau: projeter(panneau, camera),
    };
  });
};

export interface Vu {
  facade: Facade;
  disposition: Disposition;
  ecran: Ecran;
  repos: Record<ChaineId, LieuChaine>;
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
