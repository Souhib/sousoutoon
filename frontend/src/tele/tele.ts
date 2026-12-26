/**
 * La télé : ce que font les gestes. Elle relie trois choses qui ne se connaissent pas, l'antenne (la
 * grille du serveur), le lecteur (les flux) et l'immeuble (la caméra).
 */
import { type Api, ErreurApi } from "../api/client";
import { categorieDe, CHAINES, jumelleDe } from "../api/chaines";
import {
  type CategorieId,
  type ChaineId,
  type Passage,
  type Qualite,
  type Reglages,
  type Seance,
} from "../api/types";
import { type Adresse, FACADE, type Historique, profondeur } from "../etat/adresses";
import { ecrire, ecrireLecture, type EtatLecture, lire, type Reprise } from "../etat/magasin";
import { type Immeuble } from "../immeuble/contrat";
import { Lecteur } from "../lecteur/lecteur";
import { type Demande, ErreurFlux, type Perte } from "../lecteur/ouverture";
import {
  duree,
  enCours,
  estAPreparer,
  positionDirecte,
  situer,
  TOLERANCE_DIRECT_MS,
} from "../temps/grille";

const COMMANDES_MS = 3500;
/** En arrivant, le temps de lire le titre. */
const ARRIVEE_MS = 4500;
const CHOIX_FIN_MS = 15_000;
/** Deux changements plus rapprochés que cela sont un zapping : on attend le dernier. */
const ZAPPING_MS = 450;
const RETOUR_MS = [400, 1000, 2000, 4000, 8000, 10_000];
/** Une place gardée sur une chaîne s'oublie : le lendemain, on veut le direct. */
const OUBLI_MS = 6 * 3600e3;
/** Un décodeur qui tombe deux fois de suite sur le même programme ne sait pas le lire. */
const ACCIDENT_MS = 20_000;
/** Des fichiers ont leurs toutes dernières images abîmées : pour qui les regarde en différé, c'est la fin. */
const BOUT_ABIME_MS = 5000;
/** Une image qui finit un peu avant l'heure annoncée attend la suite ; bien avant, son fichier est tronqué. */
const TRONQUE_MS = 180_000;
/** Assez longtemps en plein écran pour rendre la mémoire de la façade. */
const REPOS_MS = 45_000;

interface Options {
  api: Api;
  videos: [HTMLVideoElement, HTMLVideoElement];
  maintenant: () => number;
  historique: (sur: (a: Adresse) => void) => Historique;
  calme: () => boolean;
}

interface Vers {
  demande: Demande;
  direct: boolean;
  /** Le même programme autrement (langue, flux perdu) : en attendant, il continue à l'écran. */
  suite?: boolean;
}

/** Plus rien ne joue, et rien ne repart sans changer de place ou de programme. */
const ARRETS: ReadonlySet<EtatLecture["quoi"]> = new Set(["panne", "fin", "entracte"]);

const CLE_REPRISES = "sousoutoon.reprises";
/** Le sous-titre que la séance montre d'office ; une image, elle, est déjà fondue dans le film. */
function sousTitreDOffice(s: Seance, r: Reglages): number | null {
  const piste = s.sous_titres.find((x) => x.index === s.sous_titre_defaut);
  return r.sous_titres !== "jamais" && piste?.url ? piste.index : null;
}
/** Le navigateur n'a rien tiré du flux : c'est le fichier, pas le réseau. */
const indechiffrable = (perte: Perte) => perte === "decodage" || perte === "muet";
const cleProgramme = (p: Passage) => `${p.chaine}/${p.seq}/${p.debut_ms}`;

export class Tele {
  readonly lecteur: Lecteur;
  immeuble: Immeuble | null = null;
  readonly #api: Api;
  readonly #maintenant: () => number;
  readonly #calme: () => boolean;
  readonly #historique: Historique;

  #vers: Vers | null = null;
  /** La place reprise par l'ouverture en cours : rendue si l'on repart avant la première image. */
  #enMain: Reprise | null = null;
  /** Ce qu'on demandait quand la panne est venue : « Réessayer » le redemande tel quel. */
  #ratee: Vers | null = null;
  #essais = 0;
  #tour = 0;
  #dernierZap = 0;
  /** Programme que ce navigateur n'a pas su décoder : la prochaine séance sera convertie. */
  #prudent: string | null = null;
  #accident = { cle: "", quand: 0 };
  #prepare: string | null = null;
  #rattrape = 0;
  /** La pause vient du spectateur, et non du téléphone qui s'est éteint. */
  #pauseVoulue = false;
  /** En se cachant, la page suivait le direct : le téléphone peut l'avoir arrêtée depuis. */
  #suivait = false;

  #retour: ReturnType<typeof setTimeout> | undefined;
  #repli: ReturnType<typeof setTimeout> | undefined;
  #oubli: ReturnType<typeof setTimeout> | undefined;
  #survol: ReturnType<typeof setTimeout> | undefined;
  #repos: ReturnType<typeof setTimeout> | undefined;
  #silence: ReturnType<typeof setTimeout> | undefined;

  constructor(o: Options) {
    this.#api = o.api;
    this.#maintenant = o.maintenant;
    this.#calme = o.calme;
    this.#historique = o.historique((a) => {
      this.#recevoir(a);
    });
    this.lecteur = new Lecteur(o.videos, o.api, o.maintenant, {
      cale: (oui) => {
        this.#surCale(oui);
      },
      pause: (oui) => {
        if (lire().lecture?.enPause !== oui) ecrireLecture({ enPause: oui });
      },
      recul: () => {
        this.#surRecul();
      },
      bout: () => {
        this.#surBout();
      },
      fin: () => {
        this.#surFin();
      },
      perte: (p) => {
        this.#surPerte(p);
      },
      sonRefuse: (oui) => {
        ecrire({ sonRefuse: oui });
      },
      roles: () => {
        this.surRoles();
      },
    });
    ecrire({ reprises: this.#lireReprises() });
  }

  /** Branché par l'écran, qui pose les vidéos selon leur rôle. */
  surRoles: () => void = () => undefined;

  /** Où l'on est dans le programme affiché : dans le flux, ou là où l'on vient de demander d'aller. */
  position_ms(): number {
    const p = lire().lecture?.passage;
    if (!p) return 0;
    const vers = this.#vers ?? this.#ratee;
    if (vers && !vers.suite)
      return vers.demande.position_ms ?? positionDirecte(p, this.#maintenant());
    const joue = this.lecteur.active?.seance?.passage;
    const entracte = lire().lecture?.etat.quoi === "entracte";
    return joue && cleProgramme(joue) === cleProgramme(p) && !entracte
      ? this.lecteur.position_ms()
      : positionDirecte(p, this.#maintenant());
  }

  /* ------------------------------------------------------------ les distances */

  /** Première vue de la visite, d'après l'adresse. */
  demarrer(): Adresse {
    const a = this.#historique.poser();
    if (a.vue !== "facade") this.#montrer(a, true);
    return a;
  }

  entrer(chaine: ChaineId): void {
    this.#aller({ vue: "regarder", chaine });
  }

  /** Change de chaîne sans changer de distance. */
  zapper(chaine: ChaineId): void {
    const { vue, chaine: ici } = lire();
    if (vue === "facade") {
      this.entrer(chaine);
      return;
    }
    if (chaine === ici) {
      this.montrerCommandes();
      return;
    }
    this.#aller({ vue, chaine });
  }

  /** Une touche de la télécommande : la catégorie. La même encore une fois : l'autre fenêtre sous le même store. */
  composer(categorie: CategorieId): void {
    const { vue, chaine } = lire();
    const la = vue !== "facade" && categorieDe(chaine) === categorie;
    this.zapper(la ? jumelleDe(chaine) : categorie);
  }

  voisine(sens: 1 | -1): void {
    const i = CHAINES.indexOf(lire().chaine);
    const chaine = CHAINES[(i + sens + CHAINES.length) % CHAINES.length];
    if (chaine) this.zapper(chaine);
  }

  voirSuite(chaine: ChaineId = lire().chaine): void {
    this.#aller({ vue: "suite", chaine });
  }

  revenirAuFilm(): void {
    if (lire().vue === "suite") this.#historique.reculer(1);
  }

  /** Retour, Échap : ferme ce qui est ouvert, sinon recule d'un cran. */
  reculer(): void {
    const { panneau, vue } = lire();
    if (panneau) ecrire({ panneau: null });
    else if (vue !== "facade") this.#historique.reculer(1);
  }

  versFacade(): void {
    const { vue, chaine } = lire();
    if (vue !== "facade") this.#historique.reculer(profondeur({ vue, chaine }));
  }

  #aller(a: Adresse): void {
    this.#historique.avancer(a);
    this.#montrer(a, false);
  }

  /** Une adresse venue du navigateur : bouton Retour, bouton Suivant. */
  #recevoir(a: Adresse): void {
    const { vue, chaine } = lire();
    // On a changé de chaîne depuis la suite : la marche d'en dessous porte encore l'ancienne.
    if (vue === "suite" && a.vue === "regarder" && a.chaine !== chaine) {
      a = { vue: "regarder", chaine };
      this.#historique.avancer(a);
    }
    this.#montrer(a, false);
  }

  #montrer(a: Adresse, sansVoyage: boolean): void {
    const avant = lire();
    const quitte = a.vue === "facade";
    // Depuis la façade, on rouvre toujours : au retour, le son s'est éteint et les essais ont cessé.
    const change =
      a.chaine !== null && (a.chaine !== avant.chaine || !avant.lecture || avant.vue === "facade");
    const autreVue = a.vue !== avant.vue;
    ecrire({
      vue: a.vue,
      chaine: a.chaine ?? avant.chaine,
      // Zapper pendant qu'on entre, c'est encore entrer.
      route: autreVue || avant.route === "vue" ? "vue" : "chaine",
      vise: null,
      panneau: null,
    });
    clearTimeout(this.#repos);
    // Le clic donne le focus au bouton, qui se croit visé : la chaîne s'ouvre, il n'y a plus rien à préparer.
    clearTimeout(this.#survol);
    if (quitte) this.#quitter();
    else if (change) this.#ouvrirChaine(a.chaine);
    if (autreVue) this.taireCommandes();

    this.#voyager(a, sansVoyage || this.#calme());
  }

  #voyager(a: Adresse, sansVoyage: boolean): void {
    if (!this.immeuble) {
      this.#arriver();
      return;
    }
    void this.immeuble.aller(a.vue, a.chaine, { sansVoyage }).then((arrive) => {
      if (arrive) this.#arriver();
    });
  }

  /** L'immeuble vient d'être remplacé : le nouveau se met où l'on en était. */
  replacer(): void {
    const { vue, chaine } = lire();
    this.#voyager(vue === "facade" ? FACADE : { vue, chaine }, true);
  }

  #arriver(): void {
    const { vue } = lire();
    ecrire({ route: null });
    if (vue === "facade") {
      this.lecteur.arreter();
      ecrire({ lecture: null });
      return;
    }
    if (this.lecteur.active?.demande.chaine === lire().chaine) this.lecteur.congedier();
    if (vue !== "regarder") return;
    this.montrerCommandes(ARRIVEE_MS);
    this.#repos = setTimeout(() => {
      this.immeuble?.reposer();
    }, REPOS_MS);
  }

  #quitter(): void {
    this.#retenir();
    this.#annuler();
    this.lecteur.baisserLeSon();
  }

  /* ------------------------------------------------------------ ouvrir un flux */

  #ouvrirChaine(chaine: ChaineId): void {
    this.#retenir();
    const rapide = Date.now() - this.#dernierZap < ZAPPING_MS;
    this.#dernierZap = Date.now();
    this.lecteur.baisserLeSon();
    this.#pauseVoulue = false;
    const vers = this.#versChaine(chaine);
    const { chaines, reprises } = lire();
    const t = this.#maintenant();
    const reprise = reprises[chaine];
    this.#enMain = vers.direct ? null : (reprise ?? null);
    ecrire({
      lecture: {
        chaine,
        passage: vers.direct ? chaines && enCours(chaines[chaine].passages, t) : null,
        direct: vers.direct,
        enPause: false,
        etat: { quoi: "ouverture", depuis: Date.now() },
        seance: null,
        sousTitre: null,
      },
    });
    if (reprise && !vers.direct) {
      this.#oublier(chaine);
      this.annoncer("Vous en étiez là. Le direct a continué sans vous.");
    }
    this.#lancer(vers, rapide ? 260 : 0);
  }

  /** Où mène une chaîne : là où l'on s'était arrêté, sinon au direct. */
  #versChaine(chaine: ChaineId): Vers {
    const r = lire().reprises[chaine];
    const base = { chaine, qualite: lire().qualite, audio: null, incruste: null };
    if (r && this.#maintenant() - r.fin_ms < OUBLI_MS)
      return { direct: false, demande: { ...base, seq: r.seq, position_ms: r.position_ms } };
    return { direct: true, demande: { ...base, seq: null, position_ms: null } };
  }

  #annuler(): void {
    this.#tour++;
    this.#vers = null;
    this.#ratee = null;
    this.#essais = 0;
    this.#prepare = null;
    clearTimeout(this.#retour);
  }

  #lancer(vers: Vers, delai_ms = 0): void {
    this.#annuler();
    this.#vers = vers;
    void this.#tenter(delai_ms);
  }

  async #tenter(delai_ms = 0): Promise<void> {
    const vers = this.#vers;
    if (!vers) return;
    const tour = this.#tour;
    clearTimeout(this.#retour);
    const { etat } = lire().lecture ?? {};
    if (etat?.quoi !== "ouverture")
      ecrireLecture({ etat: { quoi: "ouverture", depuis: Date.now() } });
    try {
      const vu = await this.lecteur.jouer(vers.demande, {
        delai_ms,
        prudent: this.#prudent === this.#cleVisee(vers.demande),
        // Lue quand l'image arrive : on a pu appuyer sur Pause entre-temps.
        enPause: () => this.#pauseVoulue,
        suite: vers.suite ?? false,
      });
      if (vu && tour === this.#tour) this.#surImage(vers, this.#pauseVoulue);
    } catch (e) {
      if (tour === this.#tour) this.#surEchec(vers, e);
    }
  }

  #surImage(vers: Vers, enPause: boolean): void {
    const seance = this.lecteur.active?.seance;
    if (!seance) return;
    this.#essais = 0;
    this.#vers = null;
    const { lecture, reglages } = lire();
    const avant = lecture?.passage?.seq === seance.passage.seq ? lecture.seance : null;
    const sousTitre = lecture?.sousTitre ?? null;
    // Un choix fait à la main se garde ; sinon, le sous-titre suit la langue qu'on vient de prendre.
    const choisi = avant !== null && sousTitre !== sousTitreDOffice(avant, reglages);
    const existe =
      sousTitre === null || seance.sous_titres.some((s) => s.index === sousTitre && s.url);
    ecrireLecture({
      passage: seance.passage,
      seance,
      direct: vers.direct,
      enPause,
      etat: { quoi: "lecture" },
      sousTitre: choisi && existe ? sousTitre : sousTitreDOffice(seance, reglages),
    });
    if (vers.direct) this.#oublier(vers.demande.chaine);
    // Pendant un voyage, l'ancienne vidéo est encore à l'écran : c'est l'arrivée qui la congédie.
    setTimeout(() => {
      if (!lire().route && this.lecteur.active?.seance === seance) this.lecteur.congedier();
    }, 300);
  }

  #surEchec(vers: Vers, e: unknown): void {
    if (e instanceof ErreurFlux) {
      if (indechiffrable(e.perte)) this.#surDecodage(vers, e.perte);
      else this.#reessayer();
      return;
    }
    const code = e instanceof ErreurApi ? e.code : "interne";
    const attente = e instanceof ErreurApi ? e.attendre_ms : null;
    switch (code) {
      case "interdit":
        ecrire({ interdit: true });
        return;
      case "complet": {
        const ms = Math.min(60_000, Math.max(2000, attente ?? 8000));
        ecrireLecture({ etat: { quoi: "complet", reprise: Date.now() + ms } });
        this.#reessayer(ms);
        return;
      }
      case "illisible":
        this.#enPanne();
        return;
      case "pas_encore":
        this.#reessayer(1000);
        return;
      case "inconnu":
      case "invalide":
        // Un programme retiré de la grille, ou un direct qui vient de changer.
        if (vers.direct && this.#essais < 3) this.#reessayer();
        else if (vers.direct) this.#enPanne();
        else {
          this.annoncer("Ce programme n’est plus disponible. Vous voilà en direct.");
          this.#rejoindre(vers.demande.chaine);
        }
        return;
      case "interne":
        if (this.#essais < 2) this.#reessayer();
        else this.#enPanne();
        return;
      case "reseau":
        ecrire({ connexion: false });
        this.#reessayer();
    }
  }

  #reessayer(ms?: number): void {
    const attente = ms ?? RETOUR_MS[Math.min(this.#essais, RETOUR_MS.length - 1)];
    this.#essais++;
    clearTimeout(this.#retour);
    this.#retour = setTimeout(() => void this.#tenter(), attente);
  }

  #enPanne(): void {
    const vers = this.#vers;
    clearTimeout(this.#retour);
    this.#vers = null;
    this.#ratee = vers && !vers.direct && !vers.suite ? vers : null;
    this.#pauseVoulue = false;
    ecrireLecture({ etat: { quoi: "panne" } });
    // L'écriteau couvre l'ancien programme : on ne doit plus l'entendre.
    this.lecteur.pause();
  }

  /** « Réessayer », et tout ce qui relance une chaîne arrêtée. */
  relancer(): void {
    const l = lire().lecture;
    if (!l) return;
    // Un essai était prévu pour plus tard : c'est maintenant.
    if (this.#vers) void this.#tenter();
    else if (this.#ratee) {
      ecrireLecture({ enPause: false });
      this.#lancer(this.#ratee);
    } else if (l.direct || !l.passage) this.#rejoindre(l.chaine);
    else this.#placer(l.passage, this.lecteur.position_ms());
  }

  /* ------------------------------------------------------------ incidents en cours de route */

  #surCale(oui: boolean): void {
    const l = lire().lecture;
    if (!l) return;
    if (oui && l.etat.quoi === "lecture")
      ecrireLecture({ etat: { quoi: "cale", depuis: Date.now() } });
    if (!oui && l.etat.quoi === "cale") ecrireLecture({ etat: { quoi: "lecture" } });
  }

  /** Le flux s'est éteint. Le film continue sur son avance pendant qu'on en ouvre un autre. */
  #surPerte(perte: Perte): void {
    const l = lire().lecture;
    if (!l?.passage || this.#vers || ARRETS.has(l.etat.quoi)) return;
    const p = l.passage;
    if (indechiffrable(perte)) {
      if (!l.direct && duree(p) - this.lecteur.position_ms() < BOUT_ABIME_MS) {
        this.#surFin();
        return;
      }
      if (!this.#retenter(this.#cleVisee(p), perte)) {
        this.#enPanne();
        return;
      }
    }
    this.#annuler();
    this.#vers = {
      direct: l.direct,
      suite: true,
      demande: {
        ...this.#demande(p),
        position_ms: Math.min(this.lecteur.position_ms(), duree(p) - 1000),
      },
    };
    void this.#tenterEnSilence();
  }

  /** Comme `#tenter`, sans dire « ouverture » : à l'écran, rien ne s'est encore arrêté. */
  async #tenterEnSilence(): Promise<void> {
    const tour = this.#tour;
    const vers = this.#vers;
    if (!vers) return;
    const position = Math.round(this.lecteur.position_ms());
    vers.demande = { ...vers.demande, position_ms: Math.max(0, position) };
    const enPause = () => lire().lecture?.enPause ?? false;
    try {
      const vu = await this.lecteur.jouer(vers.demande, {
        prudent: this.#prudent === this.#cleVisee(vers.demande),
        enPause,
        suite: true,
      });
      if (vu && tour === this.#tour) this.#surImage(vers, enPause());
    } catch (e) {
      if (tour !== this.#tour) return;
      const illisible = e instanceof ErreurFlux && indechiffrable(e.perte);
      const reseau = e instanceof ErreurApi ? e.code === "reseau" : !illisible;
      if (!reseau) {
        this.#surEchec(vers, e);
        return;
      }
      if (e instanceof ErreurApi) ecrire({ connexion: false });
      const ms = RETOUR_MS[Math.min(this.#essais++, RETOUR_MS.length - 1)];
      clearTimeout(this.#retour);
      this.#retour = setTimeout(() => void this.#tenterEnSilence(), ms);
    }
  }

  #surDecodage(vers: Vers, perte: Perte): void {
    if (this.#retenter(this.#cleVisee(vers.demande), perte)) this.#reessayer(0);
    else this.#enPanne();
  }

  /**
   * Le programme que vise une demande ; sans numéro, c'est celui qui passe. Chaîne et numéro, rien de plus : la
   * grille commence au programme en cours, et ne dirait rien d'un autre, déjà passé.
   */
  #cleVisee({ chaine, seq }: Pick<Demande, "chaine" | "seq">): string {
    const passages = lire().chaines?.[chaine].passages ?? [];
    return `${chaine}/${seq ?? enCours(passages, this.#maintenant())?.seq}`;
  }

  /**
   * Le décodeur a renoncé : la première fois on recommence, la deuxième on fait convertir, ensuite c'est non.
   * Muet, il le resterait : on fait convertir tout de suite.
   */
  #retenter(cle: string, perte: Perte): boolean {
    if (this.#prudent === cle) return false;
    const { cle: avant, quand } = this.#accident;
    if (perte === "muet" || (avant === cle && Date.now() - quand < ACCIDENT_MS))
      this.#prudent = cle;
    this.#accident = { cle, quand: Date.now() };
    return true;
  }

  /* ------------------------------------------------------------ le temps */

  /** Une fois par seconde : la grille avance, et le direct avec elle. */
  battre(): void {
    const { lecture: l, chaines } = lire();
    if (!l || !chaines) return;
    const t = this.#maintenant();
    const courant = enCours(chaines[l.chaine].passages, t);
    const p = l.passage;

    if (l.etat.quoi === "fin") {
      if (Date.now() >= l.etat.echeance) this.auDirect();
      return;
    }
    // Un programme en panne ne bloque pas la chaîne : au suivant, on repart.
    if (l.etat.quoi === "panne") {
      if (l.direct && courant && (!p || cleProgramme(courant) !== cleProgramme(p)))
        this.#rejoindre(l.chaine);
      return;
    }
    const entracte = l.etat.quoi === "entracte";
    if ((l.etat.quoi !== "lecture" && !entracte) || !p) return;

    const s = situer(p, this.position_ms(), t);
    if (l.direct && l.enPause && s.retard_ms > TOLERANCE_DIRECT_MS) {
      ecrireLecture({ direct: false });
      return;
    }
    if (!l.direct || l.enPause || this.#vers) return;

    // Le serveur a refait la grille : ce programme n'est plus celui de l'antenne. S'il commence dans un
    // instant, c'est seulement qu'on l'a enchaîné un peu tôt.
    const aLHeure = p.debut_ms <= t && t < p.fin_ms - 1000;
    const remplace = aLHeure && courant && cleProgramme(courant) !== cleProgramme(p);
    if (remplace || t > p.fin_ms + TOLERANCE_DIRECT_MS) {
      this.#rejoindre(l.chaine);
      return;
    }
    if (entracte && t >= p.fin_ms) {
      this.#enchainer(p);
      return;
    }
    // Là où l'image a déjà fini, il n'y a pas de direct à rattraper.
    const rattrapable = t < p.fin_ms && t - p.debut_ms < (l.seance?.duree_ms ?? duree(p));
    if (s.retard_ms > TOLERANCE_DIRECT_MS && rattrapable && Date.now() - this.#rattrape > 20_000) {
      this.#rattrape = Date.now();
      this.auDirect(true);
      return;
    }
    const suivant = chaines[l.chaine].passages.find((x) => x.debut_ms === p.fin_ms);
    if (suivant && estAPreparer(p, t) && this.#prepare !== cleProgramme(suivant)) {
      this.#prepare = cleProgramme(suivant);
      this.lecteur.preparer({ ...this.#demande(suivant, false), position_ms: 0 });
    }
  }

  /** L'image du programme est finie. */
  #surFin(): void {
    const l = lire().lecture;
    const p = l?.passage;
    // En allant ailleurs, ce qui vient de finir n'est plus ce qu'on regarde.
    if (!l || !p || ARRETS.has(l.etat.quoi) || (this.#vers && !this.#vers.suite)) return;
    if (!l.direct) {
      ecrire({ panneau: null });
      ecrireLecture({ etat: { quoi: "fin", echeance: Date.now() + CHOIX_FIN_MS } });
      return;
    }
    const reste = p.fin_ms - this.#maintenant();
    if (reste > TRONQUE_MS) this.#enPanne();
    // Finie avant l'heure : elle reste là, et la suite vient à la sienne.
    else if (reste > 1000) ecrireLecture({ etat: { quoi: "entracte" } });
    else this.#enchainer(p);
  }

  /** Encore un instant d'image : la suite se met en marche, cachée et muette, pour paraître sans à-coup. */
  #surBout(): void {
    const l = lire().lecture;
    if (!l?.passage || !l.direct || !this.#prepare || this.#vers) return;
    if (l.passage.fin_ms - this.#maintenant() < 1000) this.lecteur.elancer();
  }

  /** En direct, le programme d'après prend le relais. */
  #enchainer(p: Passage): void {
    const suivant = lire().chaines?.[p.chaine].passages.find((x) => x.debut_ms === p.fin_ms);
    if (!suivant) {
      this.#rejoindre(p.chaine);
      return;
    }
    this.#passer(suivant, true);
    this.#lancer({
      direct: true,
      demande: { ...this.#demande(suivant, false), position_ms: 0 },
    });
    this.montrerCommandes();
  }

  /**
   * Un recul du site a déjà dit s'il quittait le direct. Le plein écran de l'iPhone et la vignette de Firefox
   * ont leurs propres boutons : reculer par là, c'est aussi vouloir le différé.
   */
  #surRecul(): void {
    const l = lire().lecture;
    if (!l?.passage || !l.direct || this.#vers || ARRETS.has(l.etat.quoi)) return;
    const { retard_ms } = situer(l.passage, this.lecteur.position_ms(), this.#maintenant());
    if (retard_ms > TOLERANCE_DIRECT_MS) ecrireLecture({ direct: false });
  }

  /** Passe à ce programme. De l'ancien, rien ne se reporte : ses pistes portent d'autres numéros. */
  #passer(p: Passage, direct: boolean): void {
    const avant = lire().lecture?.passage;
    const autre = !avant || cleProgramme(avant) !== cleProgramme(p);
    ecrireLecture({
      passage: p,
      direct,
      enPause: false,
      ...(autre ? { seance: null, sousTitre: null } : {}),
    });
    this.#pauseVoulue = false;
  }

  /** Une demande pour ce programme ; sans `memesPistes`, le serveur choisit selon les réglages. */
  #demande(p: Passage, memesPistes = true): Demande {
    const { lecture, qualite } = lire();
    const s = memesPistes && lecture?.passage?.seq === p.seq ? lecture.seance : null;
    return {
      chaine: p.chaine,
      seq: p.seq,
      position_ms: 0,
      qualite,
      audio: s?.audio ?? null,
      incruste: s?.incruste ?? null,
    };
  }

  /** Va à un endroit d'un programme : dans le tampon si l'on peut, sinon par une autre séance. */
  #placer(p: Passage, position_ms: number): void {
    const l = lire().lecture;
    if (!l) return;
    const position = Math.round(Math.min(Math.max(0, position_ms), duree(p) - 1000));
    const meme = l.passage && cleProgramme(l.passage) === cleProgramme(p) && l.seance;
    const direct = situer(p, position, this.#maintenant()).enDirect;
    this.#pauseVoulue = false;
    if (meme && this.lecteur.chercher(position)) {
      this.#annuler();
      ecrireLecture({ direct, enPause: false, etat: { quoi: "lecture" } });
      this.lecteur.reprendre();
      return;
    }
    // Avant de changer de programme : ensuite, rien ne dirait plus que ces pistes sont celles d'un autre.
    const demande = { ...this.#demande(p), position_ms: position };
    this.#passer(p, direct);
    this.#lancer({ direct, demande });
  }

  #rejoindre(chaine: ChaineId): void {
    const { chaines, qualite } = lire();
    const p = chaines && enCours(chaines[chaine].passages, this.#maintenant());
    const l = lire().lecture;
    const memes = p && l?.passage?.seq === p.seq ? this.#demande(p) : null;
    if (p) this.#passer(p, true);
    else ecrireLecture({ direct: true, enPause: false });
    this.#lancer({
      direct: true,
      demande: {
        chaine,
        qualite,
        audio: memes?.audio ?? null,
        incruste: memes?.incruste ?? null,
        seq: null,
        position_ms: null,
      },
    });
  }

  auDebut(): void {
    const p = lire().lecture?.passage;
    if (!p) return;
    this.#placer(p, 0);
    this.annoncer("Retour au début. Le direct continue sans vous.");
    this.montrerCommandes(6000);
  }

  auDirect(enSilence = false): void {
    const { lecture: l, chaines } = lire();
    if (!l || !chaines) return;
    this.#pauseVoulue = false;
    this.#oublier(l.chaine);
    const t = this.#maintenant();
    const courant = enCours(chaines[l.chaine].passages, t);
    if (courant && l.passage && cleProgramme(courant) === cleProgramme(l.passage))
      this.#placer(courant, positionDirecte(courant, t));
    else this.#rejoindre(l.chaine);
    if (enSilence) return;
    this.annoncer("Vous êtes de nouveau en direct.");
    this.montrerCommandes();
  }

  /** La pince lâchée quelque part sur la corde. */
  placer(position_ms: number): void {
    const p = lire().lecture?.passage;
    if (!p) return;
    const t = this.#maintenant();
    const direct = t < p.fin_ms ? positionDirecte(p, t) : duree(p);
    if (t < p.fin_ms && position_ms >= direct - TOLERANCE_DIRECT_MS) this.auDirect();
    else this.#placer(p, position_ms);
    this.montrerCommandes();
  }

  /** Depuis son début, un programme déjà commencé : celui de l'antenne, ou celui d'après. */
  depuisDebut(p: Passage): void {
    ecrire({ vise: null });
    this.#placer(p, 0);
    this.annoncer(`${p.titre}, depuis le début.`);
  }

  /** En différé, à la fin : le programme qui suivait, depuis son début. */
  async suivantDepuisDebut(): Promise<void> {
    const { lecture: l, chaines } = lire();
    if (!l?.passage || !chaines) return;
    const seq = l.passage.seq + 1;
    const connu = chaines[l.chaine].passages.find((p) => p.seq === seq);
    try {
      const p = connu ?? (await this.#api.programmes(l.chaine, seq, 1))[0];
      if (p) this.#placer(p, 0);
      else this.auDirect();
    } catch {
      this.auDirect();
    }
  }

  basculerPause(): void {
    const l = lire().lecture;
    if (!l || ARRETS.has(l.etat.quoi)) return;
    // Trop de monde : derrière l'écriteau, le film d'avant joue encore, s'il y en avait un.
    if (l.etat.quoi === "complet" && this.lecteur.active?.demande.chaine !== l.chaine) return;
    this.#pauseVoulue = !l.enPause;
    if (l.enPause) {
      ecrireLecture({ enPause: false });
      this.lecteur.reprendre();
    } else {
      ecrireLecture({ enPause: true });
      this.lecteur.pause();
    }
    this.montrerCommandes();
  }

  /* ------------------------------------------------------------ langue, son, réglages */

  choisirAudio(index: number): void {
    this.#changerPistes({ audio: index });
  }

  choisirSousTitre(index: number | null): void {
    const s = lire().lecture?.seance;
    const piste = s?.sous_titres.find((x) => x.index === index);
    if (piste?.genre === "image") {
      this.#changerPistes({ incruste: piste.index });
      ecrireLecture({ sousTitre: null });
      return;
    }
    ecrireLecture({ sousTitre: index });
    // Un sous-titre fondu dans l'image ne s'enlève qu'en changeant de flux.
    if (s && s.incruste !== null) this.#changerPistes({ incruste: null });
  }

  choisirQualite(qualite: Qualite): void {
    ecrire({ qualite });
    this.#changerPistes({ qualite });
  }

  #changerPistes(p: Partial<Pick<Demande, "audio" | "incruste" | "qualite">>): void {
    const l = lire().lecture;
    if (!l?.passage || !l.seance) return;
    this.#pauseVoulue = l.enPause;
    this.#lancer({
      direct: l.direct,
      suite: true,
      demande: {
        ...this.#demande(l.passage),
        position_ms: Math.round(this.lecteur.position_ms()),
        ...p,
      },
    });
  }

  async regler(r: Partial<Reglages>): Promise<void> {
    const avant = lire().reglages;
    const reglages = { ...avant, ...r };
    ecrire({ reglages });
    try {
      ecrire({ reglages: await this.#api.reglages(reglages) });
    } catch {
      ecrire({ reglages: avant });
      this.annoncer("Le réglage n’a pas pu être gardé. Réessayez dans un instant.");
    }
  }

  basculerSon(): void {
    const { muet, sonRefuse } = lire();
    const suivant = sonRefuse ? false : !muet;
    ecrire({ muet: suivant, sonRefuse: false });
    this.lecteur.muet = suivant;
    this.montrerCommandes();
  }

  /* ------------------------------------------------------------ petites choses à l'écran */

  /** En chemin, elles ne viennent pas ; celles qui sont là restent. */
  montrerCommandes(ms = COMMANDES_MS): void {
    const { vue, route, commandes } = lire();
    if (vue !== "regarder" || (route && !commandes)) return;
    if (!commandes) ecrire({ commandes: true });
    clearTimeout(this.#repli);
    this.#repli = setTimeout(() => {
      const { lecture, panneau } = lire();
      if (lecture?.enPause || panneau) this.montrerCommandes(ms);
      else this.taireCommandes();
    }, ms);
  }

  taireCommandes(): void {
    clearTimeout(this.#repli);
    if (lire().commandes) ecrire({ commandes: false });
  }

  annoncer(texte: string, ms = 4500): void {
    ecrire((e) => ({ annonce: { texte, cle: (e.annonce?.cle ?? 0) + 1 } }));
    clearTimeout(this.#silence);
    this.#silence = setTimeout(() => {
      ecrire({ annonce: null });
    }, ms);
  }

  /** Un store survolé : le flux se prépare déjà. */
  survoler(chaine: ChaineId | null): void {
    clearTimeout(this.#survol);
    clearTimeout(this.#oubli);
    if (chaine && chaine !== lire().chaine)
      this.#survol = setTimeout(() => {
        // Le programme suivant de cette chaîne est déjà en réserve : il compte plus.
        if (!this.#prepare) this.lecteur.preparer(this.#versChaine(chaine).demande);
      }, 160);
    else
      this.#oubli = setTimeout(() => {
        if (!this.#prepare) this.lecteur.oublierReserve();
      }, 3000);
  }

  /** La page se cache ; elle retient si elle suivait le direct. */
  assoupir(): void {
    this.#suivait = (lire().lecture?.direct ?? false) && !this.#pauseVoulue;
  }

  /** La page revient au premier plan, ou le réseau revient. */
  reveiller(): void {
    const l = lire().lecture;
    const suivait = this.#suivait;
    this.#suivait = false;
    if (!l) return;
    if (this.#vers) {
      clearTimeout(this.#retour);
      void (this.#vers.suite ? this.#tenterEnSilence() : this.#tenter());
      return;
    }
    this.lecteur.verifier();
    if (l.enPause && !this.#pauseVoulue && !ARRETS.has(l.etat.quoi)) {
      const t = this.#maintenant();
      const retard_ms = l.passage ? situer(l.passage, this.position_ms(), t).retard_ms : 0;
      if (suivait && retard_ms > TOLERANCE_DIRECT_MS) this.auDirect(true);
      else {
        ecrireLecture({ enPause: false });
        this.lecteur.reprendre();
      }
    }
    this.battre();
  }

  /** La page se ferme : dire au serveur que la place est libre. */
  eteindre(): void {
    this.#retenir();
    this.lecteur.arreter();
  }

  /* ------------------------------------------------------------ mémoire */

  /** Garde sa place à qui quitte une chaîne en différé ; si elle s'ouvrait encore, la place demandée. */
  #retenir(): void {
    const l = lire().lecture;
    if (l && !l.passage && !l.direct && this.#enMain) {
      this.#ecrireReprises({ ...lire().reprises, [l.chaine]: this.#enMain });
      return;
    }
    if (!l?.passage || l.direct || l.etat.quoi === "fin" || !(l.seance ?? this.#vers)) return;
    const position_ms = Math.round(this.position_ms());
    if (duree(l.passage) - position_ms < 60_000) return;
    this.#ecrireReprises({
      ...lire().reprises,
      [l.chaine]: {
        seq: l.passage.seq,
        titre: l.passage.titre,
        fin_ms: l.passage.fin_ms,
        position_ms,
      },
    });
  }

  #oublier(chaine: ChaineId): void {
    if (!lire().reprises[chaine]) return;
    const reprises = { ...lire().reprises };
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
    delete reprises[chaine];
    this.#ecrireReprises(reprises);
  }

  #lireReprises(): Partial<Record<ChaineId, Reprise>> {
    try {
      const lu = JSON.parse(localStorage.getItem(CLE_REPRISES) ?? "{}") as Partial<
        Record<ChaineId, Reprise>
      >;
      return Object.fromEntries(
        Object.entries(lu).filter(([, r]) => Date.now() - r.fin_ms < OUBLI_MS),
      );
    } catch {
      return {};
    }
  }

  #ecrireReprises(reprises: Partial<Record<ChaineId, Reprise>>): void {
    ecrire({ reprises });
    try {
      localStorage.setItem(CLE_REPRISES, JSON.stringify(reprises));
    } catch {
      // Navigation privée : la place n'est gardée que le temps de la visite.
    }
  }
}
