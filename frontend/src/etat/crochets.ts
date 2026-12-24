import { type RefObject, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { type ChaineId, type Passage } from "../api/types";
import { enCours, type Situation, situer } from "../temps/grille";
import { horloge } from "../temps/horloge";
import { surLieux, tele } from "../tele/poste";
import { imageAuRepos } from "./forme";
import { useMagasin } from "./magasin";

/** Un seul battement pour toute la page : ce qui dit l'heure change au même instant. */
const auBattement = new Set<() => void>();
let battement: ReturnType<typeof setInterval> | undefined;
const suivreLHeure = (dire: () => void) => {
  auBattement.add(dire);
  battement ??= setInterval(() => {
    for (const f of auBattement) f();
  }, 1000);
  return () => {
    auBattement.delete(dire);
    if (auBattement.size > 0) return;
    clearInterval(battement);
    battement = undefined;
  };
};

/** L'heure du serveur, arrondie à `pas` : on ne redessine que quand elle change. */
export const useHeure = (pas = 1000): number =>
  useSyncExternalStore(suivreLHeure, () => Math.floor(horloge.maintenant() / pas) * pas);

export const usePassages = (id: ChaineId): readonly Passage[] =>
  useMagasin((e) => e.chaines?.[id].passages) ?? AUCUN;
const AUCUN: readonly Passage[] = [];

/** Le programme à l'antenne ; à la seconde du changement, la grille du serveur a raison sur l'heure. */
export function useCourant(id: ChaineId, t: number): Passage | null {
  const passages = usePassages(id);
  return enCours(passages, t) ?? passages[0] ?? null;
}

export interface Instant extends Situation {
  passage: Passage;
  t: number;
}

/** Où l'on en est du programme regardé, à la seconde près. */
export function useInstant(): Instant | null {
  const t = useHeure();
  // La lecture entière : une pause, une ouverture ou un saut changent la position sans attendre la seconde.
  const passage = useMagasin((e) => e.lecture)?.passage;
  return passage ? { ...situer(passage, tele.position_ms(), t), passage, t } : null;
}

/** Garde un élément le temps qu'il s'en aille : il s'éteint pendant que la caméra part. */
export function usePresence(la: boolean, sortie_ms: number): "la" | "part" | null {
  const [reste, rester] = useState(la);
  if (la && !reste) rester(true);
  useEffect(() => {
    if (la) return;
    const t = setTimeout(() => {
      rester(false);
    }, sortie_ms);
    return () => {
      clearTimeout(t);
    };
  }, [la, sortie_ms]);
  return la ? "la" : reste ? "part" : null;
}

/**
 * Pose un élément sur un cadre de la fenêtre de près, et l'y garde pendant les voyages. Sa mise en page
 * est celle du repos ; seule une échelle suit la caméra.
 */
export function useCadre(nom: "volet" | "corde"): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(
    () =>
      surLieux(({ pres }) => {
        const e = ref.current;
        if (!e) return;
        // Peint sur le volet ou pendu à la corde : il paraît et disparaît avec eux.
        e.style.visibility = pres?.opacite ? "" : "hidden";
        if (!pres) return;
        e.style.opacity = String(pres.opacite);
        const brute = pres.image.l / imageAuRepos(innerWidth, innerHeight);
        const k = Math.abs(brute - 1) < 0.004 ? 1 : brute;
        let c = pres[nom];
        // La corde va d'un bord de l'écran à l'autre, au-delà de ses poulies.
        if (nom === "corde") c = { ...c, x: c.x - (innerWidth * k - c.l) / 2, l: innerWidth * k };
        e.style.width = `${(c.l / k).toFixed(1)}px`;
        e.style.height = `${(c.h / k).toFixed(1)}px`;
        e.style.transform = `translate(${c.x.toFixed(1)}px,${c.y.toFixed(1)}px) scale(${k.toFixed(4)})`;
      }),
    [nom],
  );
  return ref;
}
