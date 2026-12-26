/**
 * Le moteur de la façade : tient la caméra, l'horloge et les décors, et dit à un peintre quoi peindre. Il ne
 * peint que si quelque chose a changé ; une façade au repos ne coûte rien.
 */
import { categorieDe, CHAINES, parChaine } from "../api/chaines";
import { type ChaineId, type Couleur } from "../api/types";
import {
  borne,
  cadrer,
  type Camera,
  defile,
  type Ecran,
  estDebout,
  hauteurDefilee,
  pleinEcran,
  projeter,
  rampe,
  repos,
} from "./camera";
import { ciel, estJour } from "./ciel";
import {
  type CreerImmeuble,
  type EtatTele,
  type Immeuble,
  type Lieux,
  type OptionsImmeuble,
  type OptionsVoyage,
  type Repos,
  type Vue,
} from "./contrat";
import { Defilement } from "./defilement";
import { type Disposition, disposer } from "./disposition";
import { imageDe, reposer, situer } from "./lieux";
import { eclairerFacade, eclairerPres } from "./lumiere";
import { adresse, type Composition, MONDES } from "./mondes";
import { type FenetrePeinte, type Peintre, type Tableau } from "./rendu";
import { PeintreFixe } from "./rendu-fixe";
import { PeintreWebGL } from "./rendu-webgl";
import { Teles } from "./teles";
import { type Allure, approche, type Decor, type Position, preparer, type Voyage } from "./voyage";

/** Au-delà, un écran dense coûte plus qu'il ne montre : les cartes n'ont pas ce détail. */
const DENSITE_MAX = 2;
const POINTS_MAX = 3.6e6;
/** Fondu sans voyage : la nuit tombe, puis se lève. */
const FONDU_MS = 130;
/** Le lever de rideau, quand un décor vient d'arriver. */
const LEVER_MS = 350;
/** L'arrivée s'attarde un instant sur l'image avant de reculer. */
const POSE_ARRIVEE_MS = 450;
/** On ne retient pas un ordre plus longtemps que ça pour un décor qui tarde. */
const PATIENCE_MS = 1200;

/** Comment ouvrir un peintre sur la toile ; lève une erreur si c'est impossible. */
export interface Atelier {
  ouvrir(toile: HTMLCanvasElement): Peintre;
  /** L'image fixe ne voyage pas : tout déplacement y est un fondu. Et elle n'a pas de contexte à perdre. */
  webgl: boolean;
}

interface Deplacement {
  promesse: Promise<boolean>;
  resoudre: (arrive: boolean) => void;
  vers: () => Position;
  /** Par où l'on passe ; `null` pour un simple fondu. */
  voyage: Voyage | null;
  /** Où en est-on : on attend un décor, on bouge, ou (fondu) on est déjà à destination. */
  etape: "attente" | "route" | "place";
  debut: number;
  /** Défilement au départ : le doigt peut bouger la façade pendant qu'on y revient. */
  defilement: number;
}

const attendre = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export class Moteur implements Immeuble {
  readonly pret: Promise<void>;

  private readonly toile: HTMLCanvasElement;
  private readonly options: OptionsImmeuble;
  private readonly atelier: Atelier;
  private peintre: Peintre | null = null;
  private readonly teles: Teles;
  private readonly defilement: Defilement;
  private readonly abonnes = new Set<(l: Lieux) => void>();
  private readonly arrets = new AbortController();
  private readonly observateur: ResizeObserver;
  private readonly battement: ReturnType<typeof setInterval>;
  private readonly calme = matchMedia("(prefers-reduced-motion: reduce)");

  private ecran: Ecran = { l: 1, h: 1 };
  private composition: Composition;
  private disposition: Disposition;
  private vue: Vue = "facade";
  private position: Position;
  /** La façade au repos : elle ne change qu'avec l'écran. */
  private repos: Repos;
  private situes: Lieux;
  /** Vrai dès qu'on a été placé quelque part : le premier ordre n'a pas de point de départ. */
  private place = false;
  private deplacement: Deplacement | null = null;
  private ordre = 0;
  private rideau = 1;
  private leverRideau = false;
  /** Opacité de la fenêtre de près depuis qu'elle est chargée. */
  private apparition = 0;
  private cielPeint = "";
  private demande = 0;
  private attente: ReturnType<typeof setTimeout> | null = null;
  private derniere = 0;
  /** Une image de l'immeuble, posée là le temps que le contexte graphique revienne. */
  private secours: HTMLElement | null = null;
  /** La toile montre encore quelque chose : il faudra l'effacer. */
  private toilePeinte = false;
  private detruit = false;

  constructor(toile: HTMLCanvasElement, options: OptionsImmeuble, atelier: Atelier) {
    this.toile = toile;
    this.options = options;
    this.atelier = atelier;
    // une toile garde sinon la taille de son dessin, qui dépend de la sienne : elle grandirait sans fin
    toile.style.width = toile.style.height = "100%";
    this.defilement = new Defilement(options.defileur, () => {
      this.replacer();
    });
    this.mesurerEcran();
    this.composition = this.choisirComposition();
    this.disposition = this.disposerEcran();
    this.repos = reposer(this.composition.facade, this.ecran);
    this.position = this.destination("facade", "films");
    this.situes = this.situer();
    this.teles = new Teles(null, () => {
      this.demander();
    });

    const { signal } = this.arrets;
    if (atelier.webgl) {
      toile.addEventListener("webglcontextlost", this.perdre, { signal });
      toile.addEventListener("webglcontextrestored", this.retrouver, { signal });
    }
    document.addEventListener("visibilitychange", this.seCacher, { signal });
    addEventListener("resize", this.redimensionner, { signal });
    this.observateur = new ResizeObserver(this.redimensionner);
    this.observateur.observe(toile);
    this.battement = setInterval(this.suivreLeCiel, 20_000);

    this.pret = this.commencer();
    this.pret.catch(() => {
      this.detruire();
    });
  }

  get debout(): boolean {
    return estDebout(this.ecran);
  }

  get fixe(): boolean {
    return !this.peintre || !this.atelier.webgl;
  }

  aller(vue: Vue, chaine: ChaineId | null, options: OptionsVoyage = {}): Promise<boolean> {
    if (this.detruit) return Promise.resolve(false);
    const id = chaine ?? this.position.chaine;
    const mouvement = this.atelier.webgl && !options.sansVoyage && !this.calme.matches;
    if (!this.place) return this.premierPas(vue, chaine, mouvement);

    if (vue === this.vue && (id === this.position.chaine || vue === "facade")) {
      const { deplacement } = this;
      if (!deplacement) {
        if (vue === "facade") this.montrerFenetre(id);
        return Promise.resolve(true);
      }
      if (!mouvement) this.terminer();
      return deplacement.promesse;
    }
    const allure: Allure =
      vue === "facade"
        ? "retour"
        : this.vue === "facade"
          ? "entree"
          : id === this.position.chaine
            ? "suite"
            : categorieDe(id) === categorieDe(this.position.chaine)
              ? "jumelle"
              : "changement";
    if (allure === "suite" && this.debout && !this.deplacement) {
      this.vue = vue; // debout, la suite se lit sous le film, au même endroit : rien ne bouge
      this.poser(this.destination(vue, id));
      return Promise.resolve(true);
    }
    const enMouvement = this.deplacement?.etape === "route";
    this.remplacer();
    if (id !== this.position.chaine) this.teles.eclairer(id, null);
    this.vue = vue;
    this.montrerToile(true);
    this.teles.activer(true);
    // en plein écran le mur de près ne se voit pas : il attendra l'arrivée, pour ne pas gêner le voyage
    if (vue === "facade" || this.destination(vue, id).pres.opacite > 0) this.charger(vue);
    if (vue === "facade") this.montrerFenetre(id);

    const { promesse, partir } = this.prevoir(() => this.destination(vue, id));
    const partirEnfin = (): void => {
      partir(mouvement ? allure : null, enMouvement);
    };
    const { facade, pres } = this.composition;
    const decor = allure === "suite" ? pres : facade;
    if (!this.peintre || this.peintre.estPret(decor)) partirEnfin();
    else {
      const charge = this.peintre.charger(decor).catch(() => undefined);
      void Promise.race([charge, attendre(PATIENCE_MS)]).then(partirEnfin);
    }
    return promesse;
  }

  terminer(): void {
    const d = this.deplacement;
    if (!d) return;
    this.ordre++;
    if (!d.voyage) this.rideau = 0;
    this.finir(d);
    this.demander();
  }

  viser(chaine: ChaineId | null): void {
    this.teles.viser(chaine);
  }

  tele(chaine: ChaineId, etat: Partial<EtatTele>): void {
    this.teles.regler(chaine, etat);
  }

  lueur(couleur: Couleur | null): void {
    if (this.vue !== "facade") this.teles.eclairer(this.position.chaine, couleur);
  }

  surLieux(f: (lieux: Lieux) => void): () => void {
    this.abonnes.add(f);
    f(this.situes);
    return () => {
      this.abonnes.delete(f);
    };
  }

  lieux(): Lieux {
    return this.situes;
  }

  reposer(): void {
    if (!this.peintre || this.deplacement || this.vue === "facade") return;
    this.peintre.liberer(this.composition.facade);
    for (const id of CHAINES) this.peintre.vignette(id, null);
    this.teles.oublier();
    if (this.position.effacement >= 1) {
      this.peintre.liberer(this.composition.pres);
      this.apparition = 0;
      this.peintre.replier();
    }
  }

  detruire(): void {
    if (this.detruit) return;
    this.detruit = true;
    this.arrets.abort();
    this.observateur.disconnect();
    this.defilement.detruire();
    clearInterval(this.battement);
    cancelAnimationFrame(this.demande);
    if (this.attente !== null) clearTimeout(this.attente);
    this.remplacer();
    this.abonnes.clear();
    this.peintre?.detruire();
    this.peintre = null;
    this.secours?.remove();
  }

  // --- décors ---------------------------------------------------------------------------------------------

  private async commencer(): Promise<void> {
    this.peintre = this.atelier.ouvrir(this.toile);
    this.montrerToile(true);
    this.teles.confier(this.peintre, this.composition.facade);
    await this.peintre.charger(this.composition.facade);
    this.leverRideau = true;
    this.demander();
  }

  private choisirComposition(): Composition {
    return this.debout ? MONDES.telephone : MONDES.bureau;
  }

  /** Ce qu'une vue montre se charge dès qu'on y va ; la fenêtre de près, jamais avant la première entrée. */
  private charger(vue: Vue): void {
    const { facade, pres } = this.composition;
    const p = this.peintre;
    if (!p) return;
    p.charger(vue === "facade" ? facade : pres).then(
      () => {
        this.demander();
      },
      () => undefined, // le réseau manque : on s'en passe, et le prochain ordre réessaie
    );
  }

  private readonly perdre = (e: Event): void => {
    e.preventDefault(); // sans quoi le navigateur ne le rend jamais
    this.peintre = null;
    this.montrerToile(false);
    this.teles.confier(null, this.composition.facade);
    this.poser(this.position); // les textes écrits dessus changent peut-être d'encre
  };

  private readonly retrouver = (): void => {
    try {
      this.peintre = this.atelier.ouvrir(this.toile);
    } catch {
      return; // reperdu aussitôt : un autre retour suivra
    }
    this.apparition = 0;
    this.montrerToile(true);
    this.teles.confier(this.peintre, this.composition.facade);
    this.charger("facade");
    if (this.vue !== "facade") this.charger(this.vue);
    this.poser(this.position);
  };

  // --- déplacements ---------------------------------------------------------------------------------------

  private decor(): Decor {
    const { facade } = this.composition;
    return {
      ecran: this.ecran,
      monde: facade,
      echelleRepos: repos(facade, this.ecran).k,
      echellePleine: (id) => this.destination("regarder", id).camera.k,
    };
  }

  /** Où l'on est, une fois arrivé. */
  private destination(vue: Vue, chaine: ChaineId): Position {
    const { facade } = this.composition;
    const { ecran, disposition } = this;
    if (vue === "facade") {
      return {
        camera: repos(facade, ecran, defile(ecran) ? this.defilement.position : 0),
        chaine,
        ouvertures: parChaine(() => 0),
        pres: { chaine, opacite: 0 },
        effacement: 0,
        avancee: 0,
      };
    }
    // Debout, regarder et voir la suite se font au même endroit : le film en haut, le reste dessous.
    const plein = vue === "regarder" && !this.debout;
    const cible = plein ? pleinEcran(ecran) : projeter(disposition.image, disposition.camera);
    return {
      camera: cadrer(facade.fenetres[chaine].image, cible),
      chaine,
      ouvertures: parChaine((id) => (id === chaine ? 1 : 0)),
      pres: { chaine, opacite: plein ? 0 : 1 },
      effacement: plein ? 1 : 0,
      avancee: 1,
    };
  }

  /** L'arrivée part de l'image, tout contre. */
  private positionArrivee(chaine: ChaineId): Position {
    const { facade } = this.composition;
    const r = facade.fenetres[chaine].image;
    const { l, h } = this.ecran;
    const k = Math.max(l / r.l, h / r.h) * 1.02;
    const camera: Camera = { k, x: l / 2 - (r.x + r.l / 2) * k, y: h / 2 - (r.y + r.h / 2) * k };
    return { ...this.destination("facade", chaine), camera, avancee: 1 };
  }

  /** Le tout premier ordre : on n'a rien à quitter. Seule l'arrivée sur la façade est un voyage. */
  private premierPas(vue: Vue, chaine: ChaineId | null, mouvement: boolean): Promise<boolean> {
    this.place = true;
    this.vue = vue;
    const id = chaine ?? this.position.chaine;
    if (vue === "facade" && chaine !== null && mouvement) {
      this.poser(this.positionArrivee(id));
      const { promesse, partir } = this.prevoir(() => this.destination("facade", id));
      void this.attendreArrivee(id).then(() => {
        partir("arrivee", false);
      });
      return promesse;
    }
    if (vue !== "facade") {
      this.rideau = 0; // le film n'attend pas le décor
      this.charger(vue);
    }
    this.poser(this.destination(vue, id));
    return Promise.resolve(true);
  }

  private async attendreArrivee(chaine: ChaineId): Promise<void> {
    await this.peintre?.charger(this.composition.facade).catch(() => undefined);
    for (let i = 0; i < 16 && !this.teles.estPosee(chaine); i++) await attendre(50);
    this.teles.aboutir();
    this.demander();
    await attendre(POSE_ARRIVEE_MS);
  }

  /** Inscrit un déplacement. `partir` le lance, sauf si un autre ordre est venu entre-temps. */
  private prevoir(vers: () => Position): {
    promesse: Promise<boolean>;
    partir: (allure: Allure | null, enMouvement: boolean) => void;
  } {
    const ordre = ++this.ordre;
    let resoudre: Deplacement["resoudre"] = () => undefined;
    const promesse = new Promise<boolean>((r) => {
      resoudre = r;
    });
    const d: Deplacement = {
      promesse,
      resoudre,
      vers,
      voyage: null,
      etape: "attente",
      debut: 0,
      defilement: 0,
    };
    this.deplacement = d;
    return {
      promesse,
      partir: (allure, enMouvement) => {
        if (ordre !== this.ordre) return;
        if (allure) d.voyage = this.tracer(vers(), allure, enMouvement);
        d.etape = "route";
        d.defilement = this.defilement.position;
        this.demander();
      },
    };
  }

  private tracer(vers: Position, allure: Allure, enMouvement: boolean): Voyage {
    const de = this.position;
    // de la suite au film, le mur de près reste jusqu'au bout
    const reste = de.pres.opacite > 0 && de.pres.chaine === vers.chaine && vers.effacement === 1;
    const fin = reste ? { ...vers, pres: { ...vers.pres, opacite: 1 } } : vers;
    return preparer(de, fin, allure, enMouvement, this.decor());
  }

  /** Un autre ordre arrive : le précédent n'aboutira pas. */
  private remplacer(): void {
    const d = this.deplacement;
    this.deplacement = null;
    this.ordre++;
    d?.resoudre(false);
  }

  private finir(d: Deplacement): void {
    this.deplacement = null;
    this.placer(d.vers());
    if (this.vue === "facade") this.teles.eclairer(this.position.chaine, null);
    else this.charger(this.vue);
    d.resoudre(true);
  }

  private placer(p: Position): void {
    this.position = p;
    this.situes = this.situer();
    for (const f of this.abonnes) f(this.situes);
  }

  private poser(p: Position): void {
    this.placer(p);
    this.demander();
  }

  private situer(): Lieux {
    const { position, vue, ecran, disposition, rideau } = this;
    const { facade } = this.composition;
    const pres = vue === "suite" || (this.debout && vue === "regarder");
    return situer({
      facade,
      disposition,
      ecran,
      repos: this.repos,
      position,
      film: imageDe(facade, this.destination(vue, position.chaine), position.chaine),
      montrerPres: pres || (this.deplacement !== null && position.pres.opacite > 0),
      rideau,
    });
  }

  private montrerFenetre(chaine: ChaineId): void {
    if (!defile(this.ecran)) return;
    const { stores, fenetres } = this.composition.facade;
    const store = stores[categorieDe(chaine)];
    const { panneau } = fenetres[chaine];
    const { k } = repos(this.composition.facade, this.ecran);
    this.defilement.montrer((store.y - 40) * k, (panneau.y + panneau.h + 16) * k, this.ecran.h);
  }

  /** La façade suit le doigt. */
  private replacer(): void {
    if (this.vue === "facade" && !this.deplacement) {
      this.poser(this.destination("facade", this.position.chaine));
    }
  }

  // --- écran ----------------------------------------------------------------------------------------------

  private mesurerEcran(): boolean {
    const { clientWidth: l, clientHeight: h } = this.toile;
    if (l < 1 || h < 1 || (l === this.ecran.l && h === this.ecran.h)) return false;
    this.ecran = { l, h };
    return true;
  }

  private disposerEcran(): Disposition {
    const { ecran } = this;
    const { facade, pres } = this.composition;
    this.defilement.hauteur = defile(ecran) ? hauteurDefilee(facade, ecran) : 0;
    return disposer(pres, ecran);
  }

  private readonly redimensionner = (): void => {
    if (!this.mesurerEcran()) return;
    const ancienne = this.composition;
    this.composition = this.choisirComposition();
    this.disposition = this.disposerEcran();
    this.repos = reposer(this.composition.facade, this.ecran);
    if (ancienne !== this.composition) {
      this.peintre?.liberer(ancienne.facade);
      this.peintre?.liberer(ancienne.pres);
      this.apparition = 0;
      this.teles.confier(this.peintre, this.composition.facade);
      this.charger("facade");
      if (this.vue !== "facade") this.charger(this.vue);
      if (this.vue === "facade") this.montrerFenetre(this.position.chaine);
    }
    this.terminer();
    this.poser(this.destination(this.vue, this.position.chaine));
  };

  private densite(): number {
    const { l, h } = this.ecran;
    return Math.min(devicePixelRatio, DENSITE_MAX, Math.sqrt(POINTS_MAX / (l * h)));
  }

  private readonly seCacher = (): void => {
    // caché, le navigateur ne donne plus d'images : un voyage en cours ne finirait jamais
    if (document.hidden) this.terminer();
    else this.demander();
  };

  private readonly suivreLeCiel = (): void => {
    if (this.toilePeinte && JSON.stringify(ciel(this.options.maintenant())) !== this.cielPeint)
      this.demander();
  };

  // --- images ---------------------------------------------------------------------------------------------

  /** Demande une image. `lente` : la lumière seule bouge, vingt images par seconde suffisent. */
  private demander(lente = false): void {
    if (this.detruit || this.demande !== 0 || document.hidden) return;
    if (lente) {
      this.attente ??= setTimeout(() => {
        this.attente = null;
        this.demander();
      }, 50);
      return;
    }
    this.demande = requestAnimationFrame(this.image);
  }

  private readonly image = (maintenant: number): void => {
    this.demande = 0;
    const ecoule = this.derniere === 0 ? 16 : Math.min(100, maintenant - this.derniere);
    const { rideau } = this;
    const enRoute = this.avancer(maintenant, ecoule);
    const decors = this.avancerDecors(ecoule);
    if (rideau !== this.rideau) this.placer(this.position); // les textes suivent la nuit
    const teles = this.teles.avancer(ecoule);
    const visible = this.position.effacement < 1 || this.rideau > 0;
    if (visible || this.toilePeinte) this.peintre?.peindre(this.tableau());
    this.toilePeinte = visible;
    this.secourir();

    const encore = enRoute || decors || teles.images;
    this.derniere = encore || teles.lumiere ? maintenant : 0;
    if (encore) this.demander();
    else if (teles.lumiere && visible) this.demander(true);
    if (!visible && !this.deplacement) {
      this.montrerToile(false); // le film seul : la toile ne coûte plus rien à composer
      this.teles.activer(false);
    }
  };

  private montrerToile(oui: boolean): void {
    // une toile qui a perdu son contexte peut devenir toute blanche : on ne la montre pas
    this.toile.style.visibility =
      oui && (this.peintre || !this.atelier.webgl) ? "visible" : "hidden";
  }

  /** Fait avancer le déplacement en cours ; vrai s'il n'est pas fini. */
  private avancer(maintenant: number, ecoule: number): boolean {
    const d = this.deplacement;
    if (!d || d.etape === "attente") return false;
    if (d.debut === 0) d.debut = maintenant - ecoule;
    const passe = maintenant - d.debut;
    if (!d.voyage) return this.fondre(d, passe / FONDU_MS);
    const t = passe / d.voyage.duree;
    if (t >= 1) {
      this.finir(d);
      return false;
    }
    const p = d.voyage.a(t);
    const pousse = this.vue === "facade" ? (this.defilement.position - d.defilement) * t : 0;
    this.placer({ ...p, camera: { ...p.camera, y: p.camera.y - pousse } });
    return true;
  }

  /** La nuit tombe (0 à 1), on change de place, elle se lève (1 à 2). */
  private fondre(d: Deplacement, t: number): boolean {
    if (t < 1) {
      this.rideau = Math.max(this.rideau, t);
      return true;
    }
    if (d.etape === "route") {
      d.etape = "place";
      this.placer(d.vers());
    }
    this.rideau = borne(2 - t, 0, 1);
    if (t < 2) return true;
    this.finir(d);
    return false;
  }

  /** Les décors qui viennent d'arriver se découvrent en douceur ; vrai tant que c'est en cours. */
  private avancerDecors(ecoule: number): boolean {
    let encore = false;
    const enFondu = this.deplacement?.voyage === null && this.deplacement.etape !== "attente";
    if (this.leverRideau && this.rideau > 0 && !enFondu) {
      this.rideau = Math.max(0, this.rideau - ecoule / LEVER_MS);
      encore = true;
    }
    if (this.apparition < 1 && this.peintre?.estPret(this.composition.pres)) {
      const cache = this.position.pres.opacite === 0;
      this.apparition = cache ? 1 : Math.min(1, this.apparition + ecoule / LEVER_MS);
      encore = true;
    }
    return encore;
  }

  private tableau(): Tableau {
    const { composition, position, disposition, ecran, teles } = this;
    const { facade, pres } = composition;
    const heure = ciel(this.options.maintenant());
    this.cielPeint = JSON.stringify(heure);
    const opacite = position.pres.opacite * rampe(0, 1, this.apparition);
    const decor = this.decor();
    const fenetre = (id: ChaineId): FenetrePeinte => ({
      fondu: rampe(0, 1, teles.de(id).fondu),
      ombre: teles.de(id).ombre,
      ouverture: position.ouvertures[id],
      approche: approche(position.camera.k, decor, id),
    });
    return {
      ecran,
      densite: this.densite(),
      ciel: heure,
      // la fenêtre de près, une fois là, cache toute la façade
      facade:
        opacite >= 1
          ? null
          : {
              monde: facade,
              camera: position.camera,
              lampes: eclairerFacade(heure, (id) => teles.de(id)),
              fenetres: parChaine(fenetre),
            },
      pres:
        opacite > 0
          ? {
              monde: pres,
              camera: cadrer(disposition.image, imageDe(facade, position, position.pres.chaine)),
              disposition,
              lampes: eclairerPres(heure, teles.de(position.pres.chaine).lumiere),
              opacite,
            }
          : null,
      effacement: position.effacement,
      rideau: this.rideau,
    };
  }

  /** Sans contexte graphique, une image de l'immeuble tient la place sous les textes, le temps qu'il revienne. */
  private secourir(): void {
    if (this.peintre || this.vue !== "facade") {
      this.secours?.remove();
      this.secours = null;
      return;
    }
    if (!this.secours) {
      this.secours = this.toile.cloneNode() as HTMLElement;
      this.secours.removeAttribute("id");
      this.toile.after(this.secours);
    }
    const { facade } = this.composition;
    const { camera } = this.position;
    const heure = ciel(this.options.maintenant());
    const image = adresse(estJour(heure) ? facade.fixes.jour : facade.fixes.nuit);
    const [x, y] = [camera.x - facade.margeX * camera.k, camera.y - facade.margeHaut * camera.k];
    const l = (facade.l + 2 * facade.margeX) * camera.k;
    const [zenith, , horizon] = heure.couleurs.map((c) => `rgb(${c.map(Math.round).join(" ")})`);
    const toit = camera.y + (facade.horizon.toit + 24) * camera.k;
    const { style } = this.secours;
    style.visibility = "visible";
    style.background = `url("${image}") ${x}px ${y}px / ${l}px auto no-repeat, linear-gradient(${zenith}, ${horizon} ${toit}px, #0b0f13 ${toit}px)`;
  }
}

const ouvrirContexte = (toile: HTMLCanvasElement): WebGL2RenderingContext => {
  const g = toile.getContext("webgl2", {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
  });
  if (!g) throw new Error("WebGL 2 manque.");
  return g;
};

export const creerImmeuble: CreerImmeuble = (toile, options) => {
  const fichiers = new Map<string, Promise<Blob>>();
  return new Moteur(toile, options, {
    ouvrir: (t) => new PeintreWebGL(ouvrirContexte(t), fichiers),
    webgl: true,
  });
};

/** Le repli : une image de l'immeuble, de jour ou de nuit, avec les mêmes fenêtres et les mêmes lieux. */
export const creerImmeubleFixe: CreerImmeuble = (toile, options) =>
  new Moteur(toile, options, { ouvrir: (t) => new PeintreFixe(t), webgl: false });
