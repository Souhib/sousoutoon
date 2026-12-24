import { useSyncExternalStore } from "react";

/** La forme de l'écran décide de la mise en page : téléphone debout, téléphone couché, ou le reste. */
export type Forme = "debout" | "couche" | "large";

/** Les mêmes seuils que la scène : textes et décor changent de composition ensemble. */
export function formeDe(l: number, h: number): Forme {
  if (l / h < 0.8) return "debout";
  return h < 520 && l > h ? "couche" : "large";
}

const formeIci = (): Forme => formeDe(innerWidth, innerHeight);

export const useForme = (): Forme =>
  useSyncExternalStore((dire) => {
    addEventListener("resize", dire);
    return () => {
      removeEventListener("resize", dire);
    };
  }, formeIci);

/** Largeur de l'image dans la fenêtre de près, une fois la caméra posée. Le décor fait 1440 sur 900. */
export function imageAuRepos(l: number, h: number): number {
  return formeDe(l, h) === "debout" ? l : 812.46 * Math.min(l / 1440, h / 900);
}
