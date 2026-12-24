/** À part : ce morceau pèse plus que tout le reste du site, il se charge après la façade. */
import Hls, {
  type ErrorController,
  type FragmentLoaderConstructor,
  type FragmentLoaderContext,
} from "hls.js/light";
// Le module ES n'embarque pas son worker ; sans cette adresse, tout se ferait sur le fil principal.
import workerPath from "hls.js/dist/hls.worker.js?url";
import { pisteHevc, sansOrphelines } from "./orphelines";

export const saitLire = (): boolean => Hls.isSupported();

/** Charge les segments ; celui par lequel une lecture commence perd ses images orphelines. */
function chargeurSansOrphelines(surHevc: () => void): FragmentLoaderConstructor {
  const Chargeur = Hls.DefaultConfig.loader as FragmentLoaderConstructor;
  let piste: number | null = null;
  let dernier: number | null = null;
  const preparer = ({ frag }: FragmentLoaderContext, o: ArrayBuffer): ArrayBuffer => {
    if (frag.sn === "initSegment") {
      piste = pisteHevc(o);
      if (piste !== null) surHevc();
      return o;
    }
    const alaSuite = dernier !== null && frag.sn === dernier + 1;
    dernier = frag.sn;
    return piste === null || alaSuite ? o : sansOrphelines(o, piste);
  };
  return class extends Chargeur {
    override load(
      ...[contexte, reglages, rappels]: Parameters<InstanceType<FragmentLoaderConstructor>["load"]>
    ) {
      super.load(contexte, reglages, {
        ...rappels,
        onSuccess: (reponse, stats, c, reseau) => {
          const { data } = reponse;
          rappels.onSuccess(
            data instanceof ArrayBuffer ? { ...reponse, data: preparer(c, data) } : reponse,
            stats,
            c,
            reseau,
          );
        },
      });
    }
  };
}

/**
 * Devant un décodeur tombé, hls.js vide la vidéo et recommence au même endroit : l'écran devient noir, la
 * position revient à zéro, et WebKit y tourne sans fin. Ici, il s'arrête et le dit ; une autre séance
 * s'ouvre pendant que la dernière image reste à l'écran.
 */
class SansRemiseEnRoute extends Hls.DefaultConfig.errorController {
  override onErrorOut(...[evenement, erreur]: Parameters<ErrorController["onErrorOut"]>): void {
    if (erreur.details === Hls.ErrorDetails.MEDIA_SOURCE_REQUIRES_RESET) {
      erreur.fatal = true;
      delete erreur.errorAction;
    }
    super.onErrorOut(evenement, erreur);
  }
}

/** `surHevc` : ce flux ne supporte pas qu'on saute dans son tampon (Firefox, voir `orphelines.ts`). */
export const creerHls = (position_s: number, surHevc: () => void): Hls =>
  new Hls({
    ...(/firefox\//i.test(navigator.userAgent) ? { fLoader: chargeurSansOrphelines(surHevc) } : {}),
    errorController: SansRemiseEnRoute,
    workerPath,
    startPosition: position_s,
    startFragPrefetch: true,
    maxBufferLength: 30,
    maxMaxBufferLength: 60,
    backBufferLength: 60,
    maxBufferSize: 120e6,
  });

export { Hls };
