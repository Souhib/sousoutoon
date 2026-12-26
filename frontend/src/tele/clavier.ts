/**
 * Clavier et télécommande. Les flèches vont d'un élément à l'autre comme sur une télé ; Entrée et Retour
 * suffisent au reste. La corde gère elle-même ses flèches.
 */
import { CATEGORIES } from "../api/types";
import { lire, useMagasin } from "../etat/magasin";
import { plusProche, type Sens } from "../etat/voisinage";
import { basculerPleinEcran } from "./confort";
import { calme, tele } from "./poste";
import { sourisBouge } from "./souris";

const SENS: Partial<Record<string, Sens>> = {
  ArrowLeft: "gauche",
  ArrowRight: "droite",
  ArrowUp: "haut",
  ArrowDown: "bas",
};
const TENIR_MS = 6000;
const RETOURS: readonly string[] = ["Escape", "Backspace", "GoBack", "BrowserBack"];

let auClavier = false;
const racine = () => document.querySelector<HTMLElement>("main:not([aria-hidden='true'], [inert])");

const atteignables = (): HTMLElement[] =>
  [...(racine()?.querySelectorAll<HTMLElement>("button, [role='slider']") ?? [])].filter(
    (e) =>
      e.tabIndex >= 0 && !e.closest("[inert]") && e.checkVisibility({ visibilityProperty: true }),
  );

/** Pose le focus à l'endroit attendu de la vue ; sans clavier, on ne montre pas de contour. */
function focaliser(): void {
  if (!auClavier) return;
  const { vue, chaine } = lire();
  const la = atteignables();
  const but =
    vue === "facade"
      ? la.find((e) => e.dataset.chaine === chaine)
      : (la.find((e) => e.dataset.defaut) ?? la[0]);
  but?.focus({ preventScroll: vue !== "facade" });
}

function aller(sens: Sens): void {
  const la = atteignables();
  const ici = document.activeElement;
  if (!(ici instanceof HTMLElement) || !la.includes(ici)) {
    focaliser();
    return;
  }
  const boite = (e: Element) => {
    const r = e.getBoundingClientRect();
    return { x: r.x, y: r.y, l: r.width, h: r.height };
  };
  const autres = la.filter((e) => e !== ici);
  // La pince est petite et se promène : on la trouve de partout où l'on trouve sa corde.
  const cibles = autres.map((e) => boite(e.closest(".corde") ?? e));
  const e = autres[plusProche(boite(ici), cibles, sens)];
  e?.focus({ preventScroll: true });
  e?.scrollIntoView({
    block: "nearest",
    inline: "center",
    behavior: calme() ? "auto" : "smooth",
  });
}

/**
 * Dans un panneau, le navigateur ferait tourner les flèches dans un seul groupe, en validant chaque choix : ici
 * elles parcourent toute la boîte, et seule Entrée (ou Espace, qu'il sait faire) choisit.
 */
function surToucheDuPanneau(e: KeyboardEvent): void {
  const boite = document.querySelector("dialog[open]");
  const la = [...(boite?.querySelectorAll<HTMLElement>("button, input:enabled") ?? [])];
  const i = la.indexOf(document.activeElement as HTMLElement);
  const sens = SENS[e.key];
  if (sens) {
    const pas = sens === "bas" || sens === "droite" ? 1 : -1;
    (i < 0 ? (la.find((x) => x.matches(":checked")) ?? la[0]) : la[i + pas])?.focus();
  } else if (e.key === "Enter" && la[i] instanceof HTMLInputElement) la[i].click();
  // Échap, le navigateur s'en charge : il ferme la boîte.
  else if (RETOURS.includes(e.key) && e.key !== "Escape") tele.reculer();
  else return;
  e.preventDefault();
}

function surTouche(e: KeyboardEvent): void {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const { vue, panneau } = lire();
  if (["Tab", "Enter", " "].includes(e.key) || SENS[e.key]) auClavier = true;
  if (panneau) {
    surToucheDuPanneau(e);
    return;
  }

  const faire = (f: () => void) => {
    e.preventDefault();
    f();
  };
  /** Tenue, une touche se répète : ce qui avance pas à pas la suit, ce qui bascule ou recule n'a lieu qu'une fois. */
  const uneFois = (f: () => void) => {
    faire(() => {
      if (!e.repeat) f();
    });
  };
  const regarde = vue === "regarder";
  // Tant que rien n'a le focus, haut et bas changent de chaîne, commandes visibles ou non.
  const cache = regarde && !atteignables().includes(document.activeElement as HTMLElement);
  const montrer = () => {
    tele.montrerCommandes(TENIR_MS);
    // Les commandes sont inertes jusqu'au prochain dessin.
    requestAnimationFrame(focaliser);
  };
  const sens = SENS[e.key];
  // Sur un clavier français, la rangée du haut donne « & é " ' ( » : là, c'est la touche qui compte.
  const categorie = CATEGORIES[Number(/^Digit(\d)$/.exec(e.code)?.[1] ?? e.key) - 1];

  if (RETOURS.includes(e.key))
    uneFois(() => {
      if (e.key === "Escape" && document.fullscreenElement) return;
      tele.reculer();
    });
  else if (categorie)
    uneFois(() => {
      tele.composer(categorie);
    });
  else if (sens)
    faire(() => {
      if (!cache) {
        if (regarde) tele.montrerCommandes(TENIR_MS);
        aller(sens);
      } else if (sens === "haut") tele.voisine(-1);
      else if (sens === "bas") tele.voisine(1);
      else montrer();
    });
  else if (cache && (e.key === "Enter" || e.key === "Tab")) faire(montrer);
  else if (e.key === "Tab" && regarde) tele.montrerCommandes(TENIR_MS);
  else if (e.key === " " && regarde && !(document.activeElement instanceof HTMLButtonElement))
    uneFois(() => {
      tele.basculerPause();
    });
  else if (e.key === "ChannelUp" || e.key === "ChannelDown")
    faire(() => {
      tele.voisine(e.key === "ChannelUp" ? 1 : -1);
    });
  else if (e.key === "MediaPlayPause" && vue !== "facade")
    uneFois(() => {
      tele.basculerPause();
    });
  else if (e.key === "f" && vue !== "facade")
    uneFois(() => {
      basculerPleinEcran(tele);
    });
  else if (e.key === "m" && vue !== "facade")
    uneFois(() => {
      tele.basculerSon();
    });
}

/** Le focus suit la vue, une fois arrivé : sans cela, une télécommande ne sait plus où elle est. */
function suivreLaVue(): () => void {
  let ici = "";
  return useMagasin.subscribe(({ vue, route, lecture }) => {
    const la = `${vue}/${lecture?.etat.quoi === "fin"}`;
    if (route || la === ici) return;
    ici = la;
    // Les commandes sont inertes jusqu'au prochain dessin.
    setTimeout(focaliser, 60);
  });
}

export function brancherClavier(): () => void {
  const arret = suivreLaVue();
  const surSouris = (e: PointerEvent) => {
    if (e.type === "pointerdown" || sourisBouge()) auClavier = false;
  };
  addEventListener("keydown", surTouche);
  addEventListener("pointerdown", surSouris, { capture: true });
  addEventListener("pointermove", surSouris, { capture: true });
  return () => {
    arret();
    removeEventListener("keydown", surTouche);
    removeEventListener("pointerdown", surSouris, { capture: true });
    removeEventListener("pointermove", surSouris, { capture: true });
  };
}
