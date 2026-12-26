import { type Api } from "../api/client";
import { type ChaineId, type Passage } from "../api/types";
import { dansLeTampon, positionDirecte, situer } from "../temps/grille";
import { type Demande, Ouverture, type Perte } from "./ouverture";

/** Ce que devient chaque vidéo : l'écran la place et la montre selon ce rôle. */
export type Role = "vide" | "reserve" | "active" | "sortante";

export interface EvenementsLecteur {
  /** L'image s'est arrêtée faute de données, ou est repartie. */
  cale(oui: boolean): void;
  /** Mise en pause ou reprise venue d'ailleurs : casque débranché, touche du clavier, téléphone. */
  pause(oui: boolean): void;
  /** L'image vient de reculer : un geste du site, ou les boutons d'un lecteur du système. */
  recul(): void;
  /** L'image finit dans un instant : le temps qu'il faut à la suivante pour se mettre en marche. */
  bout(): void;
  fin(): void;
  perte(p: Perte): void;
  sonRefuse(oui: boolean): void;
  roles(): void;
}

interface Poste {
  video: HTMLVideoElement;
  ouverture: Ouverture | null;
}

export interface OptionsJouer {
  delai_ms?: number;
  prudent?: boolean;
  /** Lu aussi au moment du relais : la réponse a pu changer pendant l'ouverture. */
  enPause?: () => boolean;
  /** Reprise d'un flux perdu : se recaler sur l'ancien, qui a continué sur son avance. */
  suite?: boolean;
}

const memeProgramme = (o: Ouverture, d: Demande, t: number): boolean => {
  const p = o.seance?.passage;
  if (d.seq !== null) return (p?.seq ?? o.demande.seq) === d.seq;
  return p ? p.debut_ms <= t && t < p.fin_ms : o.demande.seq === null;
};

/** Un décodeur met ce temps à démarrer ; sans cette avance, l'image s'arrête d'un programme à l'autre. */
const ELAN_MS = 250;
/** Le temps laissé au navigateur pour dire lui-même que la vidéo est finie. */
const OUBLI_MS = 150;

/** Le plein écran de l'iPhone ne montre qu'une vidéo. */
type VideoIos = HTMLVideoElement & {
  webkitDisplayingFullscreen?: boolean;
  webkitExitFullscreen?: () => void;
};

/** À part, pour que TypeScript ne croie pas que `paused` n'a pas pu changer. */
const estArretee = (v: HTMLVideoElement): boolean => v.paused;

/**
 * Deux vidéos qui se relaient : l'une à l'écran, l'autre qui se prépare. La nouvelle ne prend la
 * place qu'à sa première image ; jusque-là, la dernière image de l'ancienne reste. Jamais de noir.
 */
export class Lecteur {
  readonly #postes: [Poste, Poste];
  readonly #api: Api;
  readonly #maintenant: () => number;
  readonly #ev: EvenementsLecteur;
  #active: 0 | 1 = 0;
  #sortie = false;
  /** Celle que `jouer` attend : une préparation ne doit ni la remplacer ni l'oublier. */
  #attendue: Ouverture | null = null;
  #tour = 0;
  #muet = false;
  #baisse: ReturnType<typeof setInterval> | undefined;
  #bout: ReturnType<typeof setTimeout> | undefined;
  #fin: ReturnType<typeof setTimeout> | undefined;

  constructor(
    videos: [HTMLVideoElement, HTMLVideoElement],
    api: Api,
    maintenant: () => number,
    evenements: EvenementsLecteur,
  ) {
    this.#postes = [
      { video: videos[0], ouverture: null },
      { video: videos[1], ouverture: null },
    ];
    this.#api = api;
    this.#maintenant = maintenant;
    this.#ev = evenements;
    for (const v of videos) this.#ecouter(v);
  }

  get active(): Ouverture | null {
    return this.#postes[this.#active].ouverture;
  }
  get #reserve(): Poste {
    return this.#postes[this.#active === 0 ? 1 : 0];
  }

  position_ms(): number {
    return this.active?.position_ms ?? 0;
  }

  /** Les deux vidéos, leur chaîne et leur rôle, pour qui les pose à l'écran. */
  scene(): { video: HTMLVideoElement; chaine: ChaineId | null; role: Role }[] {
    return this.#postes.map(({ video, ouverture }, i) => ({
      video,
      chaine: ouverture?.demande.chaine ?? null,
      role: !ouverture
        ? "vide"
        : i === this.#active
          ? "active"
          : this.#sortie
            ? "sortante"
            : "reserve",
    }));
  }

  /**
   * Safari n'autorise le son qu'aux vidéos touchées pendant un geste : au premier geste de la visite,
   * on les réveille toutes les deux.
   */
  reveiller(): void {
    for (const p of this.#postes) if (!p.ouverture) p.video.load();
  }

  /** Prépare en réserve, sans rien montrer. */
  preparer(d: Demande): void {
    if (this.#attendue) return;
    const r = this.#reserve.ouverture;
    if (r && !this.#sortie && this.#convient(r, d)) return;
    this.#ouvrir(d, { delai_ms: 0, prudent: false, lancer: false });
  }

  /** Met la réserve en marche, cachée et muette : au relais, son image avance déjà. */
  elancer(): void {
    const r = this.#reserve.ouverture;
    if (!r?.vue || r.morte || this.#sortie || this.#attendue) return;
    r.video.muted = true;
    r.video.play().catch(() => undefined);
  }

  oublierReserve(): void {
    if (this.#sortie || this.#attendue) return;
    this.#vider(this.#reserve);
    this.#ev.roles();
  }

  /**
   * Va vers un flux. Rend `false` si une autre demande l'a remplacé entre-temps ; rejette si le
   * serveur ou le flux refuse, l'ancienne image restant à l'écran.
   */
  async jouer(d: Demande, o: OptionsJouer = {}): Promise<boolean> {
    const tour = ++this.#tour;
    const enPause = o.enPause ?? (() => false);
    this.#attendue = null;
    const { active } = this;
    if (active && !o.suite && this.#convient(active, d) && this.#estLa(active, d)) {
      if (!this.#sortie) this.#vider(this.#reserve);
      this.#ev.roles();
      this.#sonner();
      this.#lancer(enPause());
      return true;
    }
    let r = this.#sortie ? null : this.#reserve.ouverture;
    if (!r || !this.#convient(r, d))
      r = this.#ouvrir(d, {
        delai_ms: o.delai_ms ?? 0,
        prudent: o.prudent ?? false,
        lancer: !enPause(),
      });
    this.#attendue = r;
    try {
      await r.prete;
      if (tour === this.#tour) await this.#recaler(r, d, o.suite ?? false);
    } catch (e) {
      if (tour !== this.#tour) return false;
      this.#attendue = null;
      this.#vider(this.#reserve);
      throw e;
    }
    if (tour !== this.#tour) return false;
    this.#attendue = null;
    this.#relayer(enPause());
    return true;
  }

  /** Se déplace dans le flux ouvert si le tampon l'a déjà ; `false` : il faut une autre séance. */
  chercher(position_ms: number): boolean {
    const a = this.active;
    if (!a || a.morte || !a.sautable || !dansLeTampon(a.plages(), position_ms)) return false;
    this.#tour++;
    this.#attendue = null;
    if (!this.#sortie) this.#vider(this.#reserve);
    a.video.currentTime = position_ms / 1000;
    return true;
  }

  pause(): void {
    this.active?.video.pause();
  }
  reprendre(): void {
    this.#lancer(false);
  }

  set muet(oui: boolean) {
    this.#muet = oui;
    this.#sonner();
  }

  /** Le son s'éteint en douceur quand on s'en va ; l'image, elle, continue. */
  baisserLeSon(): void {
    const v = this.active?.video;
    if (!v || v.muted) return;
    clearInterval(this.#baisse);
    let n = 8;
    this.#baisse = setInterval(() => {
      n--;
      v.volume = Math.max(0, n / 8);
      if (n > 0) return;
      clearInterval(this.#baisse);
      v.muted = true;
      v.volume = 1;
    }, 30);
  }

  /** Vérifie que le serveur nous connaît toujours : au réveil, au retour du réseau. */
  verifier(): void {
    for (const p of this.#postes) p.ouverture?.battre();
  }

  /** Libère la vidéo qu'on a quittée, une fois le voyage fini. */
  congedier(): void {
    if (!this.#sortie) return;
    this.#sortie = false;
    this.#vider(this.#reserve);
    this.#ev.roles();
  }

  arreter(): void {
    this.#tour++;
    this.#attendue = null;
    clearInterval(this.#baisse);
    clearTimeout(this.#bout);
    clearTimeout(this.#fin);
    this.#sortie = false;
    for (const p of this.#postes) this.#vider(p);
    this.#ev.roles();
  }

  /* ------------------------------------------------------------------ dedans */

  #convient(o: Ouverture, d: Demande): boolean {
    const e = o.demande;
    return (
      !o.morte &&
      e.chaine === d.chaine &&
      e.qualite === d.qualite &&
      e.audio === d.audio &&
      e.incruste === d.incruste &&
      (e.position_ms === null) === (d.position_ms === null) &&
      (e.position_ms === null ||
        d.position_ms === null ||
        Math.abs(e.position_ms - d.position_ms) < 1000) &&
      memeProgramme(o, d, this.#maintenant()) &&
      this.#rattrapable(o, d)
    );
  }

  /** Un direct préparé il y a un moment se rattrape dans son tampon ; sinon, mieux vaut en rouvrir un. */
  #rattrapable(o: Ouverture, d: Demande): boolean {
    const p = o.seance?.passage;
    if (o.sautable || !p || d.position_ms !== null) return true;
    return positionDirecte(p, this.#maintenant()) - o.position_ms < 3000;
  }

  /** L'ouverture à l'écran est-elle encore au bon endroit ? */
  #estLa(o: Ouverture, d: Demande): boolean {
    const p = o.seance?.passage;
    if (!p) return false;
    if (d.position_ms !== null) return Math.abs(o.position_ms - d.position_ms) < 3000;
    return situer(p, o.position_ms, this.#maintenant()).enDirect;
  }

  #ouvrir(d: Demande, o: { delai_ms: number; prudent: boolean; lancer: boolean }): Ouverture {
    this.#sortie = false;
    const poste = this.#reserve;
    this.#vider(poste);
    const ouverture: Ouverture = new Ouverture(poste.video, d, this.#api, o, (perte) => {
      if (this.active === ouverture) this.#ev.perte(perte);
    });
    poste.ouverture = ouverture;
    this.#ev.roles();
    return ouverture;
  }

  /** Une séance préparée d'avance a pris du retard sur le direct : on avance dans son tampon. */
  async #recaler(o: Ouverture, d: Demande, suite: boolean): Promise<void> {
    const p: Passage | undefined = o.seance?.passage;
    if (!p) return;
    const but = suite
      ? this.position_ms()
      : d.position_ms === null
        ? positionDirecte(p, this.#maintenant())
        : null;
    if (but === null || Math.abs(but - o.position_ms) < 1500) return;
    if (!o.sautable || !dansLeTampon(o.plages(), but)) return;
    await new Promise<void>((ok) => {
      const fini = () => {
        ok();
      };
      o.video.addEventListener("seeked", fini, { once: true });
      setTimeout(fini, 1500);
      o.video.currentTime = but / 1000;
    });
  }

  #relayer(enPause: boolean): void {
    clearInterval(this.#baisse);
    clearTimeout(this.#bout);
    clearTimeout(this.#fin);
    const ancienne = this.#postes[this.#active];
    // Resté sur l'ancienne, qu'on va vider, le plein écran de l'iPhone cacherait la nouvelle.
    const ios: VideoIos = ancienne.video;
    if (ios.webkitDisplayingFullscreen) ios.webkitExitFullscreen?.();
    ancienne.video.muted = true;
    ancienne.video.volume = 1;
    this.#active = this.#active === 0 ? 1 : 0;
    this.#sortie = ancienne.ouverture !== null;
    this.#sonner();
    this.#lancer(enPause);
    this.#ev.cale(false);
    this.#ev.roles();
  }

  #sonner(): void {
    clearInterval(this.#baisse);
    const v = this.active?.video;
    if (!v) return;
    v.volume = 1;
    if (!v.muted && this.#muet) v.muted = true;
    else if (v.muted && !this.#muet) {
      const jouait = !v.paused;
      v.muted = false;
      // Sans geste préalable, le navigateur arrête la vidéo au lieu de lui rendre le son.
      if (jouait && estArretee(v)) this.#taireParForce(v);
      else this.#ev.sonRefuse(false);
    }
  }

  #lancer(enPause: boolean): void {
    const v = this.active?.video;
    if (!v) return;
    if (enPause) {
      v.pause();
      return;
    }
    v.play().catch((e: unknown) => {
      if (e instanceof DOMException && e.name === "NotAllowedError" && !v.muted)
        this.#taireParForce(v);
    });
  }

  #taireParForce(v: HTMLVideoElement): void {
    v.muted = true;
    this.#ev.sonRefuse(true);
    v.play().catch(() => {
      // Même muette, elle est refusée (économie d'énergie) : il faudra un geste.
      this.#ev.pause(true);
    });
  }

  #vider(p: Poste): void {
    p.ouverture?.abandonner();
    p.ouverture = null;
  }

  #ecouter(v: HTMLVideoElement): void {
    const siActive = (faire: () => void) => () => {
      if (this.active?.video === v) faire();
    };
    v.addEventListener(
      "waiting",
      siActive(() => {
        this.#ev.cale(true);
      }),
    );
    v.addEventListener(
      "playing",
      siActive(() => {
        this.#ev.cale(false);
        this.#ev.pause(false);
      }),
    );
    v.addEventListener(
      "pause",
      siActive(() => {
        // Chrome met aussi en pause une vidéo dont le décodeur tombe. Prise pour celle du spectateur, elle
        // arrêterait la séance qu'on rouvre à sa place.
        if (!v.paused || v.ended || v.error) return;
        // Celle d'après était peut-être déjà en marche.
        if (!this.#sortie && !this.#attendue) this.#reserve.video.pause();
        this.#ev.pause(true);
      }),
    );
    let avant = 0;
    v.addEventListener("seeking", () => {
      // hls.js, lui, ne saute qu'en avant, par-dessus un trou.
      const recule = v.currentTime < avant - 1;
      avant = v.currentTime;
      if (recule && this.active?.video === v) this.#ev.recul();
    });
    v.addEventListener("timeupdate", () => {
      if (v.seeking) return;
      avant = v.currentTime;
      if (this.active?.video === v) this.#guetterLeBout(v);
    });
    v.addEventListener(
      "ended",
      siActive(() => {
        clearTimeout(this.#fin);
        this.#ev.fin();
      }),
    );
  }

  /** `timeupdate` ne vient que quatre fois par seconde : le dernier instant se vise d'avance. */
  #guetterLeBout(v: HTMLVideoElement): void {
    clearTimeout(this.#bout);
    clearTimeout(this.#fin);
    const reste = (v.duration - v.currentTime) * 1000;
    // Une vidéo finie se dit aussi en pause, et envoie un dernier `timeupdate` : ne pas la prendre pour une pause.
    if (!(reste < 2000) || (v.paused && !v.ended)) return;
    if (reste > 0) {
      this.#bout = setTimeout(
        () => {
          if (!v.paused) this.#ev.bout();
        },
        Math.max(0, reste - ELAN_MS),
      );
    }
    // Safari oublie parfois `ended` : la vidéo se dit finie, sans prévenir, et sa dernière image restait dix secondes.
    const regarder = () => {
      if (this.active?.video !== v) return;
      if (v.ended) this.#ev.fin();
      else if (!v.paused) this.#fin = setTimeout(regarder, OUBLI_MS);
    };
    this.#fin = setTimeout(regarder, Math.max(0, reste) + OUBLI_MS);
  }
}
