/** Les textes peints sur la façade : le nom sur chaque store, et sur les toiles de ses deux balcons, titres et horaires. */
import { paireDe } from "../api/chaines";
import { type CategorieId } from "../api/types";
import { priseDe } from "../immeuble";
import { type Cadre, type Repos } from "../immeuble/contrat";

/** En dessous, on ne lit plus de loin. */
const PLANCHER = 16;
/** Un titre se serre jusque-là pour tenir sur une ligne ; au-delà, deux lignes plus grandes se lisent mieux. */
const SERRE = 0.8;
/** Hauteurs de ligne d'un titre sur deux lignes et de l'horaire : celles de facade.css. */
const LIGNE = 1.06;
const LIGNE_QUAND = 1.22;
/** La toile est-elle assez large pour « commencé à 21 h 29, encore 1 h 03 » ? */
const LARGEUR_LONGUE = 15.6;
/** Il faut cette hauteur pour deux lignes de titre et une d'horaire. */
const HAUTEUR_BASSE = 60;

const borne = (min: number, v: number, max: number): number => Math.min(max, Math.max(min, v));

const poser = (e: HTMLElement | null, { x, y, l, h }: Cadre): void => {
  if (!e) return;
  const s = e.style;
  s.left = `${x.toFixed(1)}px`;
  s.top = `${y.toFixed(1)}px`;
  s.width = `${l.toFixed(1)}px`;
  s.height = `${h.toFixed(1)}px`;
};

/** Pose un store : son nom, et les deux boutons qu'il abrite, chacun sur sa fenêtre et sa toile. */
export function placer(paire: HTMLElement, categorie: CategorieId, repos: Repos): void {
  const store = repos.stores[categorie];
  const nom = paire.querySelector<HTMLElement>(".nom");
  if (nom) {
    // Sur un tout petit store, le nom garde sa taille et mord sur les rayures, pas sur les festons.
    const trop = Math.max(0, PLANCHER - store.h * 0.86);
    poser(nom, { ...store, y: store.y - trop });
    nom.style.fontSize = `${store.h * 0.86 + trop}px`;
  }
  for (const id of paireDe(categorie)) {
    const b = paire.querySelector<HTMLElement>(`[data-chaine="${id}"]`);
    const { image, panneau } = repos.fenetres[id];
    const prise = priseDe(repos, id);
    const dedans = (r: Cadre): Cadre => ({ ...r, x: r.x - prise.x, y: r.y - prise.y });
    poser(b, prise);
    poser(b?.querySelector<HTMLElement>(".cadre") ?? null, dedans(image));
    poser(b?.querySelector<HTMLElement>(".toile") ?? null, dedans(panneau));
  }

  // Les deux toiles ont la même taille : ce qui s'y écrit aussi.
  const { l, h } = repos.fenetres[categorie].panneau;
  const quand = borne(PLANCHER, h * 0.185, 40);
  const titre = borne(17, h * (l > h * 3 ? 0.32 : 0.255), 60);
  const long = borne(PLANCHER, (h * 0.78 - quand * LIGNE_QUAND) / (2 * LIGNE), titre);
  paire.style.setProperty("--quand", `${quand}px`);
  paire.style.setProperty("--titre", `${titre}px`);
  paire.style.setProperty("--long", `${long}px`);
  // React ne touche pas à ces classes : celle qu'il écrit ne change jamais.
  paire.classList.toggle("courte", l < quand * LARGEUR_LONGUE + 24);
  paire.classList.toggle("basse", h < HAUTEUR_BASSE);
  accorder(paire);
}

/**
 * Deux titres sous un même store se lisent d'un seul regard : mêmes lettres, mêmes lignes. Ils se serrent ensemble
 * pour tenir chacun sur la sienne ; si l'un des deux n'y arrive pas, il en prend deux, aussi grandes que la toile le permet.
 */
export function accorder(paire: HTMLElement): void {
  const corps = (nom: string): number => parseFloat(paire.style.getPropertyValue(nom));
  const [titre, long] = [corps("--titre"), corps("--long")];
  if (!titre) return; // pas encore posée
  const fenetres = [...paire.querySelectorAll<HTMLElement>(".fenetre")].flatMap((b) => {
    const [dit, t] = [b.querySelector(".dit"), b.querySelector(".titre")];
    return dit && t ? [{ b, dit, t }] : [];
  });
  const ecrire = (lettres: number, longs: readonly boolean[]): void => {
    paire.style.setProperty("--lettres", `${lettres}px`);
    paire.classList.toggle("deux", longs.includes(true));
    fenetres.forEach(({ b }, i) => {
      b.classList.toggle("long", longs[i] ?? false);
      b.classList.remove("muette");
    });
  };
  /** La part de chaque titre qui tient sur une ligne. On mesure à chaque taille : une lettre arrondie au pixel trompe. */
  const parts = (): number[] =>
    fenetres.map(({ t }) => (t.scrollWidth > t.clientWidth ? t.clientWidth / t.scrollWidth : 1));

  const seuil = Math.max(PLANCHER, Math.min(long, titre * SERRE));
  let lettres = titre;
  while (lettres >= seuil) {
    ecrire(lettres, []);
    const part = Math.min(1, ...parts());
    if (part === 1) return;
    lettres *= Math.min(part, 0.99);
  }

  const deborde = (e: Element): boolean => e.scrollHeight > e.clientHeight + lettres / 2;
  for (lettres = long; ; lettres = Math.max(PLANCHER, lettres * 0.95)) {
    ecrire(lettres, []);
    ecrire(
      lettres,
      parts().map((part) => part < 1),
    );
    if (lettres === PLANCHER || !fenetres.some(({ t }) => deborde(t))) break;
  }
  // Une toile basse n'a que deux lignes : l'horaire prend le bout de la seconde, ou s'efface. Coupé, il ne dirait rien.
  if (paire.classList.contains("basse"))
    for (const { b, dit } of fenetres)
      b.classList.toggle("muette", b.classList.contains("long") && deborde(dit));
}
