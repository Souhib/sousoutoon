/** Un déplacement, d'une position à une autre. Que du calcul : le moteur tient l'horloge. */
import { parChaine } from "../api/chaines";
import { type ChaineId } from "../api/types";
import { type Monde } from "./mondes";
import { borne, type Camera, type Ecran, mele, rampe, retenir, trajet } from "./camera";

export interface Position {
  /** Toujours en unités de la façade ; la fenêtre de près s'aligne sur l'image de `chaine`. */
  camera: Camera;
  /** La chaîne où l'on est, ou vers laquelle on va. */
  chaine: ChaineId;
  /** Ce que chaque fenêtre laisse voir de la vidéo posée derrière la toile, de 0 à 1. */
  ouvertures: Record<ChaineId, number>;
  /** La fenêtre de près, et devant quelle chaîne elle est posée. */
  pres: { chaine: ChaineId; opacite: number };
  /** 1 = la toile n'est plus là, il ne reste que la vidéo. */
  effacement: number;
  /** 0 = façade, 1 = arrivé près de l'image. */
  avancee: number;
}

export interface Voyage {
  duree: number;
  /** La position à la fraction `t` du temps, de 0 à 1. */
  a(t: number): Position;
}

/** `jumelle` : d'une fenêtre à l'autre du même store, un pas de côté. */
export type Allure = "entree" | "changement" | "jumelle" | "suite" | "retour" | "arrivee";

const DUREES: Record<Allure, (longueur: number) => number> = {
  entree: (s) => borne(s * 520, 650, 1500),
  changement: () => 1150,
  jumelle: () => 700,
  suite: () => 780,
  retour: (s) => borne(s * 520, 650, 1400),
  arrivee: () => 1700,
};

const doux = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const vif = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
/** Déjà en mouvement : pas de nouveau départ arrêté. */
const lance = (t: number): number => 1 - (1 - t) ** 2;

export interface Decor {
  ecran: Ecran;
  monde: Monde;
  /** Échelle de la façade au repos, et échelle où l'image de la chaîne remplit l'écran. */
  echelleRepos: number;
  echellePleine(chaine: ChaineId): number;
}

/** À quel point on est près d'une chaîne : 0 à l'échelle de la façade, 1 quand son image remplit l'écran. */
export const approche = (k: number, d: Decor, chaine: ChaineId): number =>
  borne(Math.log(k / d.echelleRepos) / Math.log(d.echellePleine(chaine) / d.echelleRepos), 0, 1);

export const preparer = (
  de: Position,
  vers: Position,
  allure: Allure,
  enMouvement: boolean,
  d: Decor,
): Voyage => {
  const chemin = trajet(de.camera, vers.camera, d.ecran, allure === "changement" ? 1.75 : 1.12);
  const elan = enMouvement ? lance : allure === "changement" || allure === "jumelle" ? vif : doux;
  const meme = de.chaine === vers.chaine;

  // La fenêtre de près reste en place si on ne la quitte pas ; sinon elle s'efface au départ, revient à l'arrivée.
  const depart = depuisPres(de, vers);
  const reste = meme && depart.opacite > 0 && vers.pres.opacite > 0;
  const pres = (e: number): Position["pres"] => {
    if (reste) return { chaine: vers.chaine, opacite: mele(depart.opacite, vers.pres.opacite, e) };
    const sortie = depart.opacite * (1 - rampe(0, 0.1, e));
    if (sortie > 0) return { chaine: depart.chaine, opacite: sortie };
    return { chaine: vers.chaine, opacite: vers.pres.opacite * rampe(0.84, 0.97, e) };
  };

  // L'avancée suit le zoom, corrigée pour tomber juste aux deux bouts.
  const brute = (k: number, e: number): number =>
    mele(approche(k, d, de.chaine), approche(k, d, vers.chaine), e);
  const ecart0 = de.avancee - brute(de.camera.k, 0);
  const ecart1 = vers.avancee - brute(vers.camera.k, 1);

  return {
    duree: DUREES[allure](chemin.longueur),
    a: (t) => {
      const e = elan(t);
      const camera =
        t <= 0 ? de.camera : t >= 1 ? vers.camera : retenir(chemin.a(e), d.monde, d.ecran);
      return {
        camera,
        chaine: vers.chaine,
        ouvertures: parChaine((id) =>
          id === vers.chaine
            ? mele(de.ouvertures[id], vers.ouvertures[id], rampe(0.5, 0.85, e))
            : // celle qu'on quitte reprend vite son image fixe
              de.ouvertures[id] * (1 - rampe(0, 0.22, e)),
        ),
        pres: pres(e),
        effacement: Math.max(
          de.effacement * (1 - rampe(0, 0.14, e)),
          vers.effacement * rampe(0.84, 1, e),
        ),
        avancee: borne(brute(camera.k, e) + mele(ecart0, ecart1, e), 0, 1),
      };
    },
  };
};

/** Quand la toile est effacée, on peut encore choisir le décor d'où l'on part : personne ne le voit. */
const depuisPres = (de: Position, vers: Position): Position["pres"] =>
  de.effacement >= 1
    ? { chaine: de.chaine, opacite: vers.chaine === de.chaine ? vers.pres.opacite : 0 }
    : de.pres;
