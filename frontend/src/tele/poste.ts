/** Le poste : l'unique télé de la page, ses deux vidéos, et tout ce qui la relie au monde. */
import { api, ErreurApi } from "../api/client";
import { suivre } from "../api/fil";
import { CHAINES } from "../api/chaines";
import { type ChaineId, type Couleur } from "../api/types";
import { Historique } from "../etat/adresses";
import { ecrire, ecrireChaine, lire, rangerChaines, useMagasin } from "../etat/magasin";
import { creerImmeuble, creerImmeubleFixe } from "../immeuble";
import { type Immeuble, type Lieux } from "../immeuble/contrat";
import { codecsEnPlus } from "../lecteur/codecs";
import { MIRES } from "../linge/Tissu";
import { enCours, fixeDe } from "../temps/grille";
import { horloge } from "../temps/horloge";
import { brancherConfort } from "./confort";
import { Tele } from "./tele";

const mouvementReduit = matchMedia("(prefers-reduced-motion: reduce)");
/** Pas de voyage : c'est le réglage de la personne, ou celui de son appareil. */
export const calme = (): boolean => mouvementReduit.matches || !lire().reglages.voyage;

function creerVideo(): HTMLVideoElement {
  const v = document.createElement("video");
  v.playsInline = true;
  v.preload = "auto";
  v.disablePictureInPicture = true;
  v.setAttribute("aria-hidden", "true");
  v.tabIndex = -1;
  return v;
}

export const videos: [HTMLVideoElement, HTMLVideoElement] = [creerVideo(), creerVideo()];

export const tele = new Tele({
  api,
  videos,
  maintenant: horloge.maintenant,
  historique: (sur) => new Historique(window, sur),
  calme,
});

/* ---------------------------------------------------------------- les lieux */

const abonnes = new Set<(l: Lieux) => void>();
let derniers: Lieux | null = null;

/** Suit la géométrie de la scène ; rappelle tout de suite avec la dernière connue. */
export function surLieux(f: (l: Lieux) => void): () => void {
  abonnes.add(f);
  if (derniers) f(derniers);
  return () => {
    abonnes.delete(f);
  };
}

/* ---------------------------------------------------------------- l'immeuble */

type Fabrique = (toile: HTMLCanvasElement, defileur: HTMLElement) => Promise<Immeuble>;

/** WebGL si possible, sinon l'image fixe de l'immeuble avec les mêmes commandes. */
const fabriquer: Fabrique = async (toile, defileur) => {
  const options = { maintenant: horloge.maintenant, defileur };
  let immeuble: Immeuble | undefined;
  try {
    immeuble = creerImmeuble(toile, options);
    await immeuble.pret;
    return immeuble;
  } catch {
    immeuble?.detruire();
    return creerImmeubleFixe(toile, options);
  }
};

/** La fenêtre d'où l'on recule à l'arrivée : là où il y a du monde, sinon les Films. */
function chaineLaPlusVue(): ChaineId {
  const { chaines } = lire();
  const vus = (id: ChaineId) => chaines?.[id].spectateurs ?? 0;
  return CHAINES.reduce<ChaineId>((m, id) => (vus(id) > vus(m) ? id : m), "films");
}

const CLE_ARRIVEE = "sousoutoon.arrivee";

/** L'arrivée, un recul depuis une fenêtre, se joue une fois par jour. */
function arriveeDue(): boolean {
  if (calme()) return false;
  const jour = new Date().toDateString();
  try {
    if (localStorage.getItem(CLE_ARRIVEE) === jour) return false;
    localStorage.setItem(CLE_ARRIVEE, jour);
    return true;
  } catch {
    return false;
  }
}

/** Une télé éteinte n'éclaire pas son mur. Sans rien dire, la scène croirait que son image tarde, et l'allumerait en gris. */
const ETEINTE: Couleur = [0, 0, 0];

/** Montre à la scène ce qui passe et qui regarde ; seulement ce qui a changé. */
function eclairer(immeuble: Immeuble): () => void {
  const vus = new Map<ChaineId, string>();
  const dire = () => {
    const { chaines } = lire();
    if (!chaines) return;
    for (const id of CHAINES) {
      const c = chaines[id];
      const t = horloge.maintenant();
      const fixe = fixeDe(c, t);
      const image = fixe?.url ?? enCours(c.passages, t)?.images.fond ?? null;
      const tetes = Math.min(6, c.spectateurs);
      const couleur = c.passages.length === 0 ? ETEINTE : (fixe?.couleur ?? null);
      const cle = `${image}|${tetes}|${couleur === ETEINTE}`;
      if (vus.get(id) === cle) continue;
      vus.set(id, cle);
      immeuble.tele(id, { image, couleur, tetes });
    }
  };
  dire();
  return useMagasin.subscribe((e, avant) => {
    if (e.chaines !== avant.chaines) dire();
  });
}

/** La couleur moyenne de l'image qui joue, pour éclairer le mur autour de la fenêtre. */
function sonder(immeuble: Immeuble): () => void {
  const toile = document.createElement("canvas");
  toile.width = 16;
  toile.height = 9;
  const c = toile.getContext("2d", { willReadFrequently: true });
  const t = setInterval(() => {
    const v = tele.lecteur.active?.video;
    const visible = lire().vue === "suite" || immeuble.debout;
    if (!c || !v || !visible || v.readyState < 2 || document.hidden) return;
    c.drawImage(v, 0, 0, 16, 9);
    const { data } = c.getImageData(0, 0, 16, 9);
    let [r, g, b] = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      r += data[i] ?? 0;
      g += data[i + 1] ?? 0;
      b += data[i + 2] ?? 0;
    }
    const n = data.length / 4;
    immeuble.lueur([r / n, g / n, b / n]);
  }, 400);
  return () => {
    clearInterval(t);
  };
}

/** Allume tout. Rend de quoi tout éteindre. */
export function allumer(toile: HTMLCanvasElement, defileur: HTMLElement): () => void {
  const fins: (() => void)[] = [];
  let eteint = false;
  let premier: (() => void) | null = null;
  const grille = new Promise<void>((ok) => {
    premier = ok;
  });

  const fil = suivre({
    antenne: (a) => {
      horloge.caler(a.maintenant_ms);
      const chaines = rangerChaines(a.chaines, lire().chaines);
      if (chaines) ecrire({ chaines });
      premier?.();
    },
    chaine: (c) => {
      ecrireChaine(c.id, c);
    },
    fixe: (chaine, fixe) => {
      ecrireChaine(chaine, { fixe });
    },
    spectateurs: (chaine, spectateurs) => {
      ecrireChaine(chaine, { spectateurs });
    },
    connexion: (ok) => {
      if (lire().connexion !== ok) ecrire({ connexion: ok });
    },
  });
  fins.push(fil.arreter);

  const connaitre = () =>
    api.moi().then(
      (moi) => {
        ecrire({ moi, reglages: moi.reglages, interdit: false });
      },
      (e: unknown) => {
        if (e instanceof ErreurApi && e.code === "interdit") {
          ecrire({ interdit: true });
          fil.arreter();
        } else if (!eteint) setTimeout(() => void connaitre(), 3000);
      },
    );
  const connu = connaitre();
  const tic = setInterval(() => {
    tele.battre();
  }, 1000);
  fins.push(() => {
    clearInterval(tic);
  });
  fins.push(brancherConfort(tele, fil.relancer));

  const monter = async (f: Fabrique) => {
    const immeuble = await f(toile, defileur);
    if (eteint) {
      immeuble.detruire();
      return null;
    }
    tele.immeuble = immeuble;
    const arrets = [
      immeuble.surLieux((l) => {
        derniers = l;
        for (const a of abonnes) a(l);
      }),
      eclairer(immeuble),
      sonder(immeuble),
    ];
    const demonter = () => {
      for (const a of arrets) a();
      immeuble.detruire();
    };
    fins.push(demonter);
    return { immeuble, demonter };
  };

  void (async () => {
    // Les réglages décident du mouvement, la grille des images : on ne montre rien au hasard.
    await Promise.race([Promise.all([connu, grille]), new Promise((ok) => setTimeout(ok, 2500))]);
    const monte = await monter(fabriquer);
    if (!monte) return;
    const { immeuble, demonter } = monte;
    // La façade est là : le lecteur se charge maintenant, pour que la première fenêtre s'ouvre vite.
    void Promise.all([import("../lecteur/hls"), codecsEnPlus()]).catch(() => undefined);
    // Les mires servent quand plus rien n'arrive : il serait trop tard pour les demander.
    for (const mire of Object.values(MIRES)) new Image().src = mire;
    // Un contexte perdu revient d'ordinaire tout seul ; s'il tarde, l'image fixe le remplace.
    toile.addEventListener("webglcontextlost", () => {
      const t = setTimeout(() => {
        demonter();
        void monter((c, d) =>
          Promise.resolve(creerImmeubleFixe(c, { maintenant: horloge.maintenant, defileur: d })),
        ).then(() => {
          tele.replacer();
        });
      }, 4000);
      toile.addEventListener("webglcontextrestored", () => {
        clearTimeout(t);
      });
    });

    if (tele.demarrer().vue !== "facade") return;
    if (!arriveeDue()) {
      void immeuble.aller("facade", null, { sansVoyage: true });
      return;
    }
    const finir = () => {
      immeuble.terminer();
    };
    const gestes = ["pointerdown", "keydown", "wheel"] as const;
    for (const g of gestes) addEventListener(g, finir, { capture: true });
    // Un premier ordre avec une chaîne, c'est l'arrivée : la caméra recule depuis cette fenêtre.
    await immeuble.aller("facade", chaineLaPlusVue());
    for (const g of gestes) removeEventListener(g, finir, { capture: true });
  })();

  return () => {
    eteint = true;
    for (const f of fins) f();
    tele.lecteur.arreter();
  };
}
