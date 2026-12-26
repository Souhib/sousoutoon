/** La façade : le moteur WebGL, et son repli quand WebGL manque. Même contrat (`contrat.ts`). */
import { parEtages } from "./lieux";
import { MONDES } from "./mondes";

export { ambiance, type Ambiance } from "./ciel";
export { priseDe } from "./lieux";
export { creerImmeuble, creerImmeubleFixe } from "./moteur";

/** L'ordre de lecture des stores : il change avec la composition. */
export const ETAGES = {
  debout: parEtages(MONDES.telephone.facade),
  large: parEtages(MONDES.bureau.facade),
};
