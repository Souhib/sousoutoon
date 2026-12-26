/** La grille, sans horloge ni réseau : tout se déduit d'une liste de programmes et d'une heure. */
import { type Chaine, type Fixe, type Passage } from "../api/types";

/**
 * Sous ce retard, on est « en direct » : le temps d'ouvrir un flux et un bref accroc ne doivent pas
 * faire basculer l'affichage en différé.
 */
export const TOLERANCE_DIRECT_MS = 10_000;

export const duree = (p: Passage): number => p.fin_ms - p.debut_ms;

/** Le programme à l'antenne, même si le serveur n'a pas encore annoncé le changement. */
export function enCours(passages: readonly Passage[], t: number): Passage | null {
  return passages.find((p) => p.debut_ms <= t && t < p.fin_ms) ?? null;
}

/**
 * L'image fixe d'une chaîne, sauf si elle date du programme d'avant : la prochaine peut tarder vingt secondes, et
 * l'image du nouveau programme en tient lieu.
 */
export function fixeDe(c: Chaine, t: number): Fixe | null {
  const p = enCours(c.passages, t);
  const perimee = c.fixe && p?.images.fond && c.fixe.prise_ms < p.debut_ms;
  return perimee ? null : c.fixe;
}

/** Les programmes à venir, dans l'ordre. */
export function aVenir(passages: readonly Passage[], t: number, nombre = 11): Passage[] {
  return passages.filter((p) => p.debut_ms > t).slice(0, nombre);
}

export interface Situation {
  /** Où est la pince, de 0 à 1. */
  vous: number;
  /** Où est l'ampoule, de 0 à 1 ; 1 si le direct est déjà passé à un autre programme. */
  direct: number;
  position_ms: number;
  retard_ms: number;
  enDirect: boolean;
  /** Le direct n'est plus sur ce programme. */
  depasse: boolean;
}

export function situer(p: Passage, position_ms: number, t: number): Situation {
  const d = Math.max(1, duree(p));
  const borne = (x: number) => Math.min(1, Math.max(0, x));
  const position = Math.min(d, Math.max(0, position_ms));
  const retard = Math.max(0, t - (p.debut_ms + position));
  const depasse = t >= p.fin_ms;
  return {
    vous: borne(position / d),
    direct: borne((t - p.debut_ms) / d),
    position_ms: position,
    retard_ms: retard,
    enDirect: !depasse && retard <= TOLERANCE_DIRECT_MS,
    depasse,
  };
}

/**
 * Ce qui pend à la corde de la suite. En différé d'un programme ou plus, celui qui passe en ce
 * moment vient en premier : sans lui, il n'apparaîtrait nulle part.
 */
export function corde(
  passages: readonly Passage[],
  regarde: Passage | null,
  t: number,
): { passage: Passage; enCeMoment: boolean }[] {
  const courant = enCours(passages, t);
  const suite = aVenir(passages, t).map((passage) => ({ passage, enCeMoment: false }));
  if (courant && regarde && courant.seq !== regarde.seq)
    suite.unshift({ passage: courant, enCeMoment: true });
  return suite;
}

/** Le direct, si l'heure tombe dans ce programme ; sinon sa fin. */
export const positionDirecte = (p: Passage, t: number): number =>
  Math.min(duree(p), Math.max(0, t - p.debut_ms));

/** Vrai si cette position (en ms) est déjà dans le tampon, avec un peu d'avance derrière elle. */
export function dansLeTampon(
  plages: readonly (readonly [number, number])[],
  position_ms: number,
): boolean {
  return plages.some(([a, b]) => position_ms >= a * 1000 && position_ms <= b * 1000 - 500);
}

/** Faut-il préparer le programme suivant ? Assez tôt pour être prêt, assez tard pour servir. */
export const PREPARATION_MS = 20_000;
export function estAPreparer(p: Passage, t: number): boolean {
  const reste = p.fin_ms - t;
  return reste > 0 && reste <= PREPARATION_MS;
}
