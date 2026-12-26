/** Une scène de remplacement pour les tests : le contrat, avec de simples rectangles et sans dessin. */
import { CHAINES, parCategorie, parChaine } from "../api/chaines";
import { CATEGORIES, type ChaineId } from "../api/types";
import {
  type CreerImmeuble,
  type EtatTele,
  type Lieux,
  type Repos,
  type Vue,
} from "../immeuble/contrat";

const repos: Repos = {
  echelle: 1,
  toit: 0,
  stores: parCategorie((c) => ({ x: CATEGORIES.indexOf(c) * 480, y: 0, l: 440, h: 30 })),
  fenetres: parChaine((id) => {
    const x = CHAINES.indexOf(id) * 240;
    return { image: { x, y: 40, l: 200, h: 112 }, panneau: { x, y: 160, l: 200, h: 60 } };
  }),
};
const PRES = {
  image: { x: 40, y: 40, l: 560, h: 315 },
  volet: { x: 640, y: 40, l: 300, h: 340 },
  corde: { x: 20, y: 420, l: 960, h: 200 },
  opacite: 1,
};

const lieuxDe = (vue: Vue, chaine: ChaineId): Lieux => {
  const film = vue === "suite" ? PRES.image : { x: 0, y: 0, l: 1024, h: 576 };
  const loin = vue === "facade";
  return {
    facade: { repos, x: 0, y: 0, echelle: 1, opacite: loin ? 1 : 0 },
    images: parChaine((id) => (id === chaine && !loin ? film : repos.fenetres[id].image)),
    pres: vue === "suite" ? PRES : null,
    ecran: film,
    avancee: loin ? 0 : 1,
  };
};

/** Ce que la scène dit en chemin : le test choisit l'instant du voyage. */
export let dire: (l: Partial<Lieux>) => void = () => undefined;

/** Ce que la page a dit de montrer dans une fenêtre. */
const teles = new Map<ChaineId, Partial<EtatTele>>();
export const montree = (id: ChaineId) => teles.get(id);

export const creerImmeubleEssai: CreerImmeuble = () => {
  const abonnes = new Set<(l: Lieux) => void>();
  let actuels = lieuxDe("facade", "films");
  dire = (l) => {
    for (const f of abonnes) f({ ...actuels, ...l });
  };
  return {
    pret: Promise.resolve(),
    debout: false,
    fixe: false,
    aller: (vue, chaine) => {
      actuels = lieuxDe(vue, chaine ?? "films");
      for (const f of abonnes) f(actuels);
      return Promise.resolve(true);
    },
    terminer: () => undefined,
    viser: () => undefined,
    tele: (id, etat) => {
      teles.set(id, etat);
    },
    lueur: () => undefined,
    surLieux: (f) => {
      abonnes.add(f);
      f(actuels);
      return () => abonnes.delete(f);
    },
    lieux: () => actuels,
    reposer: () => undefined,
    detruire: () => {
      abonnes.clear();
    },
  };
};
