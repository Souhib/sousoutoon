import { type Api, ErreurApi } from "../api/client";
import { type DemandeSeance, type Seance } from "../api/types";
import { codecsEnPlus } from "./codecs";

/**
 * Pourquoi un flux s'est arrêté : cela décide de la façon d'en rouvrir un. « muet » : le navigateur a de quoi
 * lire, n'en tire aucune image et ne dit rien.
 */
export type Perte = "reseau" | "decodage" | "seance" | "muet";

export class ErreurFlux extends Error {
  readonly perte: Perte;
  constructor(perte: Perte) {
    super(perte);
    this.perte = perte;
  }
}

/** Ce que l'on veut voir ; les codecs et l'attente sont l'affaire de l'ouverture. */
export type Demande = Omit<DemandeSeance, "codecs">;

export interface OptionsOuverture {
  /** Attente avant de demander : un zapping rapide ne doit pas ouvrir quatre séances. */
  delai_ms: number;
  /** Vrai après un échec de décodage : demander une conversion, que tout le monde lit. */
  prudent: boolean;
  /** Commence à jouer dès que possible, sans le son ; sinon attend sur sa première image. */
  lancer: boolean;
}

const VIE_MS = 20_000;
/** De l'avance devant soi, et pas une image pendant ce temps : le décodeur n'en fera rien. */
const MUET_MS = 5000;
const AVANCE_MUETTE_S = 3;

const attendre = (ms: number, signal: AbortSignal) =>
  new Promise<void>((ok) => {
    const t = setTimeout(ok, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      ok();
    });
  });

/** La première image réellement affichable, y compris quand la vidéo est en pause. */
function premiereImage(video: HTMLVideoElement, signal: AbortSignal): Promise<void> {
  return new Promise((ok) => {
    signal.addEventListener("abort", () => {
      ok();
    });
    const vue = () => {
      if (video.readyState >= 2 && !video.seeking) ok();
    };
    if ("requestVideoFrameCallback" in video) {
      const image = video.requestVideoFrameCallback(() => {
        ok();
      });
      signal.addEventListener("abort", () => {
        video.cancelVideoFrameCallback(image);
      });
    }
    // Certains navigateurs ne rappellent pas pour une vidéo cachée ou en pause.
    video.addEventListener("timeupdate", vue, { signal });
    video.addEventListener(
      "canplay",
      () => {
        setTimeout(vue, 120);
      },
      { signal },
    );
  });
}

/**
 * Une séance et la vidéo qui la joue, du premier octet à l'adieu. Une ouverture dépassée s'abandonne
 * à tout moment : si le serveur répond quand même, on lui dit aussitôt que c'est fini.
 */
export class Ouverture {
  readonly demande: Demande;
  readonly video: HTMLVideoElement;
  /** Se règle à la première image. Rejette avec `ErreurApi` ou `ErreurFlux`. */
  readonly prete: Promise<void>;
  seance: Seance | null = null;
  /** Le flux ne donnera plus rien ; sa dernière image, elle, reste à l'écran. */
  morte = false;
  /** Faux : aller ailleurs, même dans le tampon, demande une autre séance. */
  sautable = true;
  readonly #api: Api;
  readonly #o: OptionsOuverture;
  readonly #fin = new AbortController();
  readonly #surPerte: (p: Perte) => void;
  #vue = false;
  /** Où en était l'image, d'après la vidéo elle-même. */
  #derniere = 0;
  #rejeter: (e: Error) => void = () => undefined;
  #detacher: () => void = () => undefined;

  constructor(
    video: HTMLVideoElement,
    demande: Demande,
    api: Api,
    options: OptionsOuverture,
    surPerte: (p: Perte) => void,
  ) {
    this.video = video;
    this.demande = demande;
    this.#api = api;
    this.#o = options;
    this.#surPerte = surPerte;
    this.prete = new Promise<void>((ok, ko) => {
      this.#rejeter = ko;
      this.#ouvrir().then(ok, ko);
    });
    // Une préparation refusée échoue en silence, et ne resservira pas : au moment voulu, on redemande.
    this.prete.catch(() => {
      this.morte = true;
    });
  }

  /** La première image est là. */
  get vue(): boolean {
    return this.#vue;
  }

  get position_ms(): number {
    if (!this.seance) return this.demande.position_ms ?? 0;
    // Avant la première image, `currentTime` peut encore valoir zéro.
    if (!this.#vue) return this.seance.position_ms;
    // Et une vidéo dont le décodeur est tombé peut y revenir.
    return this.video.readyState > 0 ? this.video.currentTime * 1000 : this.#derniere;
  }

  plages(): [number, number][] {
    const b = this.video.buffered;
    return Array.from({ length: b.length }, (_, i) => [b.start(i), b.end(i)]);
  }

  abandonner(): void {
    if (this.#fin.signal.aborted) return;
    this.#fin.abort();
    this.morte = true;
    this.#detacher();
    this.video.pause();
    if (this.seance) this.#api.fin(this.seance.jeton);
  }

  async #ouvrir(): Promise<void> {
    const { signal } = this.#fin;
    if (this.#o.delai_ms) await attendre(this.#o.delai_ms, signal);
    const { prudent } = this.#o;
    const codecs = prudent ? [] : await codecsEnPlus();
    if (signal.aborted) return;
    // « auto » rendrait un H.264 tel quel, avec l'image abîmée qui a fait tomber le décodeur.
    const qualite = prudent && this.demande.qualite === "auto" ? "1080" : this.demande.qualite;
    const seance = await this.#api.ouvrir({ ...this.demande, codecs, qualite });
    if (this.morte) {
      this.#api.fin(seance.jeton);
      return;
    }
    this.seance = seance;
    const battement = setInterval(this.battre, VIE_MS);
    signal.addEventListener("abort", () => {
      clearInterval(battement);
    });
    this.#derniere = seance.position_ms;
    this.video.addEventListener(
      "timeupdate",
      () => {
        if (this.video.readyState > 0) this.#derniere = this.video.currentTime * 1000;
      },
      { signal },
    );
    const image = premiereImage(this.video, signal);
    this.#guetterLeSilence();
    await this.#attacher(seance);
    if (this.#o.lancer) {
      // Muette tant qu'elle n'est pas à l'écran ; un refus se règle au moment du relais.
      this.video.muted = true;
      this.video.play().catch(() => undefined);
    }
    await image;
    if (!this.#o.lancer && this.sautable) await this.#poser();
    this.#vue = !signal.aborted;
  }

  /**
   * Le tampon d'un début de programme commence souvent un peu après zéro. En jouant, la vidéo buterait sur ce
   * trou avant que hls.js ne l'enjambe : on se pose de l'autre côté tant que personne ne regarde.
   */
  async #poser(): Promise<void> {
    const { signal } = this.#fin;
    const { video } = this;
    const debut = this.plages().find(([, fin]) => fin > video.currentTime)?.[0];
    if (signal.aborted || debut === undefined || debut <= video.currentTime) return;
    await new Promise<void>((ok) => {
      const fini = () => {
        ok();
      };
      video.addEventListener("seeked", fini, { once: true });
      signal.addEventListener("abort", fini);
      setTimeout(fini, 1500);
      video.currentTime = debut + 0.01;
    });
  }

  /** Safari, devant un flux qu'il ne sait pas décoder, attend sans fin et sans erreur. */
  #guetterLeSilence(): void {
    const { signal } = this.#fin;
    let depuis: number | null = null;
    const t = setInterval(() => {
      const ici = this.video.currentTime;
      const avance = this.plages().some(([a, b]) => a <= ici && b - ici > AVANCE_MUETTE_S);
      // Sous 2, pas d'image à cet instant : avec de l'avance, ce n'est pas le réseau. Un saut, lui, aboutit vite ;
      // `seeking` ne dit rien ici, Safari y reste aussi.
      if (!avance || this.video.readyState >= 2) depuis = null;
      else if (depuis === null) depuis = performance.now();
      else if (performance.now() - depuis >= MUET_MS) this.#perdre("muet");
    }, 500);
    signal.addEventListener("abort", () => {
      clearInterval(t);
    });
  }

  async #attacher(seance: Seance): Promise<void> {
    const { signal } = this.#fin;
    const { video } = this;
    const position = seance.position_ms / 1000;
    const module = await import("./hls");
    if (signal.aborted) return;
    if (!module.saitLire()) {
      this.#attacherNatif(seance.liste, position);
      return;
    }
    const { Hls } = module;
    const hls = module.creerHls(position, () => {
      this.sautable = false;
    });
    this.#detacher = () => {
      hls.destroy();
    };
    hls.on(Hls.Events.ERROR, (_, e) => {
      const code = e.response?.code ?? 0;
      if (!e.fatal) {
        // Le serveur a redémarré, ou cette demande est dépassée : seul un battement le dit, et hls.js
        // insisterait vingt secondes avant de renoncer.
        if (code === 404) this.battre();
        return;
      }
      if (e.type === Hls.ErrorTypes.NETWORK_ERROR) {
        this.#perdre(code === 403 || code === 404 ? "seance" : "reseau");
      } else this.#perdre("decodage");
    });
    // hls.js ne s'aperçoit d'un décodeur tombé qu'au segment suivant, jusqu'à une minute plus tard.
    video.addEventListener(
      "error",
      () => {
        this.#perdre("decodage");
      },
      { signal },
    );
    hls.loadSource(seance.liste);
    hls.attachMedia(video);
  }

  /** iPhone sans ManagedMediaSource : le système lit la liste lui-même et suit `EXT-X-START`. */
  #attacherNatif(liste: string, position: number): void {
    const { signal } = this.#fin;
    const { video } = this;
    video.addEventListener(
      "loadedmetadata",
      () => {
        if (Math.abs(video.currentTime - position) > 2) video.currentTime = position;
      },
      { signal },
    );
    video.addEventListener(
      "error",
      () => {
        const reseau = video.error?.code === MediaError.MEDIA_ERR_NETWORK;
        this.#perdre(reseau ? "reseau" : "decodage");
      },
      { signal },
    );
    this.#detacher = () => {
      video.removeAttribute("src");
      video.load();
    };
    video.src = liste;
  }

  /** Dit au serveur qu'on regarde toujours ; s'il a oublié la séance, il faut en rouvrir une. */
  battre = (): void => {
    if (!this.seance || this.morte) return;
    this.#api.vie(this.seance.jeton, this.position_ms, this.video.paused).catch((e: unknown) => {
      if (e instanceof ErreurApi && e.code === "inconnu") this.#perdre("seance");
    });
  };

  #perdre(perte: Perte): void {
    if (this.morte) return;
    this.morte = true;
    if (this.#vue) this.#surPerte(perte);
    else this.#rejeter(new ErreurFlux(perte));
  }
}
