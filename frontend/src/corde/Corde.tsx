import {
  type KeyboardEvent as ToucheReact,
  type PointerEvent as PointeurReact,
  useEffect,
  useId,
  useRef,
} from "react";
import { type Passage } from "../api/types";
import { Ampoule } from "../decor/Definitions";
import { lire } from "../etat/magasin";
import { duree, enCours, situer } from "../temps/grille";
import { horloge } from "../temps/horloge";
import { chrono, dureeDite, heure, titreCourt } from "../temps/mots";
import { calme, tele } from "../tele/poste";
import { fleche, trace } from "./fil";
import "./corde.css";

const PAS_MS = 30_000;
const GRAND_PAS_MS = 300_000;
/** Une flèche répétée ne doit pas ouvrir dix séances : on attend que la main s'arrête. */
const DECISION_MS = 600;

interface Points {
  racine: HTMLDivElement;
  vu: SVGPathElement[];
  retard: SVGPathElement[];
  avenir: SVGPathElement[];
  motif: Element;
  moi: HTMLElement;
  moiDit: HTMLElement;
  prise: HTMLElement;
  direct: HTMLElement;
  directDit: HTMLElement;
  bulle: HTMLElement;
  bouts: HTMLElement[];
}

const tousChemins = (r: Element, nom: string) => [
  ...r.querySelectorAll<SVGPathElement>(`.${nom} path`),
];
const un = (r: Element, choix: string): HTMLElement => {
  const e = r.querySelector<HTMLElement>(choix);
  if (!e) throw new Error(`corde : ${choix}`);
  return e;
};

/**
 * La corde du temps, dessinée à la main : elle bouge à chaque image quand on tire dessus, ce que
 * React n'a pas à savoir.
 */
class CordeVive {
  readonly #p: Points;
  readonly #passage: Passage;
  /** Où la pince est dessinée ; elle glisse vers la vraie position au lieu d'y sauter. */
  #vu: number | null = null;
  /** Tenue par la main ou par les flèches, avant que la décision ne parte. */
  #tenue: number | null = null;
  #survol: number | null = null;
  #dernier = 0;
  #flue = 0;
  #image = 0;
  #attente: ReturnType<typeof setTimeout> | undefined;
  #decision: ReturnType<typeof setTimeout> | undefined;

  constructor(racine: HTMLDivElement, passage: Passage) {
    this.#passage = passage;
    this.#p = {
      racine,
      vu: tousChemins(racine, "vu"),
      retard: tousChemins(racine, "retard"),
      avenir: tousChemins(racine, "avenir"),
      motif: un(racine, "pattern"),
      moi: un(racine, ".moi"),
      moiDit: un(racine, ".moi .dit"),
      prise: un(racine, ".prise"),
      direct: un(racine, ".direct"),
      directDit: un(racine, ".direct .dit"),
      bulle: un(racine, ".bulle"),
      bouts: [un(racine, ".bout.g"), un(racine, ".bout.d")],
    };
    this.#boucle();
  }

  detruire(): void {
    cancelAnimationFrame(this.#image);
    clearTimeout(this.#attente);
    clearTimeout(this.#decision);
  }

  #boucle = (): void => {
    const bouge = this.#dessiner();
    cancelAnimationFrame(this.#image);
    clearTimeout(this.#attente);
    if (bouge) this.#image = requestAnimationFrame(this.#boucle);
    else this.#attente = setTimeout(this.#boucle, 250);
  };

  /** Dessine une image ; vrai tant que la pince est en route. */
  #dessiner(): boolean {
    const { racine, moi, direct } = this.#p;
    const largeur = racine.clientWidth;
    if (!largeur) return false;
    const p = this.#passage;
    const t = horloge.maintenant();
    const s = situer(p, tele.position_ms(), t);
    const n = performance.now();
    const dt = Math.min(64, n - this.#dernier);
    this.#dernier = n;

    let bouge = false;
    const but = this.#tenue ?? s.vous;
    const avant = this.#vu ?? but;
    let a = but;
    if (this.#tenue === null && !calme() && Math.abs(but - avant) * largeur > 1.5) {
      a = avant + (but - avant) * (1 - Math.exp(-dt / 130));
      bouge = true;
    }
    this.#vu = a;
    this.#flue = (this.#flue + (a - avant) * largeur) % 7;

    const em = parseFloat(getComputedStyle(racine).fontSize);
    const b = s.direct;
    const haut = 2 * em;
    const creux = 0.75 * em;
    const poids = [
      { a, p: 0.45 * em },
      { a: b, p: 0.55 * em },
    ];
    const tirer = (chemins: SVGPathElement[], de: number, vers: number) => {
      const d = vers - de > 0.0005 ? trace(largeur, haut, creux, poids, de, vers) : "";
      for (const c of chemins) c.setAttribute("d", d);
    };
    tirer(this.#p.vu, 0, Math.min(a, b));
    tirer(this.#p.retard, a, Math.max(a, b));
    tirer(this.#p.avenir, b, 1);
    this.#p.motif.setAttribute("patternTransform", `translate(${this.#flue.toFixed(1)} 0)`);

    const accrocher = (e: HTMLElement, u: number) => {
      e.style.transform = `translate(${u * largeur}px,${haut + fleche(u, creux, poids)}px)`;
    };
    accrocher(moi, a);
    accrocher(direct, b);
    this.#parler(a, b, largeur, em, t, s.enDirect, s.depasse);
    return bouge;
  }

  #parler(
    a: number,
    b: number,
    largeur: number,
    em: number,
    t: number,
    enDirect: boolean,
    depasse: boolean,
  ) {
    const { moi, moiDit, direct, directDit, bulle, prise, bouts, racine } = this.#p;
    const p = this.#passage;
    const D = duree(p);
    const position = (this.#tenue ?? a) * D;
    const { lecture, chaines } = lire();
    const dire = (e: HTMLElement, texte: string) => {
      if (e.textContent !== texte) e.textContent = texte;
    };

    const tenue = this.#tenue !== null;
    const reprendre = (u: number) =>
      u > b ? "pas encore passé" : `reprendre à ${heure(p.debut_ms + u * D)}`;
    dire(
      moiDit,
      tenue ? reprendre(a) : `${lecture?.enPause ? "En pause" : "Vous"}, ${chrono(position)}`,
    );
    if (depasse) {
      const courant = chaines && enCours(chaines[p.chaine].passages, t);
      dire(
        directDit,
        courant
          ? `Le direct est passé à ${titreCourt(courant.titre, 28)}`
          : "Le direct est plus loin",
      );
    } else if (tenue ? a >= b : enDirect) dire(directDit, `En direct, ${heure(t)}`);
    else dire(directDit, `Le direct, ${dureeDite(t - p.debut_ms - position)} plus loin`);

    const gauche = racine.getBoundingClientRect().left;
    /** De quel côté passe l'étiquette ; `place` est ce qu'il lui faut à droite de son repère. */
    const cote = (e: HTMLElement, dit: HTMLElement, u: number, place = dit.offsetWidth / 2) => {
      e.dataset.cote =
        u * largeur < dit.offsetWidth / 2 ? "g" : largeur - u * largeur < place ? "d" : "";
      const r = dit.getBoundingClientRect();
      return [r.left - gauche, r.right - gauche] as const;
    };
    const surMoi = cote(moi, moiDit, a);
    // Sur un téléphone, l'étiquette de l'ampoule est à son côté, et non dessous.
    const large = racine.closest(".large") !== null;
    // Trop longue pour les deux côtés : l'essentiel suffit, l'écart est déjà écrit sous le titre.
    if (!large && directDit.offsetWidth + 1.4 * em > Math.max(b, 1 - b) * largeur)
      dire(directDit, "Le direct");
    const aCote = large ? undefined : directDit.offsetWidth + 1.4 * em;
    const [gd, dd] = cote(direct, directDit, b, aCote);
    // Les heures des bouts s'effacent quand l'ampoule ou son étiquette passe devant.
    const [g, d] = bouts;
    const ampoule = [b * largeur - em, b * largeur + em] as const;
    if (g && d) {
      g.style.opacity = Math.min(gd, ampoule[0]) < g.offsetWidth + 14 ? "0" : "1";
      d.style.opacity = largeur - Math.max(dd, ampoule[1]) < d.offsetWidth + 14 ? "0" : "1";
    }

    if (this.#survol === null || tenue) bulle.hidden = true;
    else {
      const u = this.#survol;
      bulle.hidden = false;
      dire(bulle, reprendre(u));
      const demi = bulle.offsetWidth / 2;
      const x = Math.min(largeur - demi, Math.max(demi, u * largeur));
      bulle.style.transform = `translate(${x}px,0) translateX(-50%)`;
      moiDit.classList.toggle("cache", x + demi > surMoi[0] - 8 && x - demi < surMoi[1] + 8);
    }
    if (bulle.hidden) moiDit.classList.remove("cache");

    racine.classList.toggle("en-direct", enDirect && !tenue);
    prise.setAttribute("aria-valuemax", String(Math.round(D / 1000)));
    prise.setAttribute("aria-valuenow", String(Math.round(position / 1000)));
    prise.setAttribute("aria-valuetext", chrono(position));
  }

  /* ---- la main */

  #lire(x: number): number {
    const r = this.#p.racine.getBoundingClientRect();
    return Math.min(1, Math.max(0, (x - r.left) / r.width));
  }
  #direct(): number {
    return situer(this.#passage, 0, horloge.maintenant()).direct;
  }

  survoler(x: number | null): void {
    this.#survol = x === null ? null : this.#lire(x);
    this.#boucle();
  }

  tirer(x: number): void {
    const b = this.#direct();
    const u = this.#lire(x);
    // L'ampoule arrête la pince : elle ne fait que tendre un peu la corde.
    this.#tenue = u > b ? Math.min(1, b + (u - b) * 0.05) : u;
    this.#boucle();
    tele.montrerCommandes(8000);
  }

  lacher(): void {
    if (this.#tenue === null) return;
    clearTimeout(this.#decision);
    const u = Math.min(this.#tenue, this.#direct());
    this.#tenue = null;
    this.#vu = u;
    tele.placer(u * duree(this.#passage));
    this.#boucle();
  }

  pousser(ms: number): void {
    const D = duree(this.#passage);
    const de = this.#tenue ?? tele.position_ms() / D;
    this.aller(de + ms / D);
  }
  aller(u: number): void {
    this.#tenue = Math.min(this.#direct(), Math.max(0, u));
    clearTimeout(this.#decision);
    this.#decision = setTimeout(() => {
      this.lacher();
    }, DECISION_MS);
    this.#boucle();
    tele.montrerCommandes(6000);
  }
}

export function Corde({ passage }: { passage: Passage }) {
  const racine = useRef<HTMLDivElement>(null);
  const vive = useRef<CordeVive | null>(null);
  const motif = useId();

  useEffect(() => {
    if (!racine.current) return;
    const c = new CordeVive(racine.current, passage);
    vive.current = c;
    return () => {
      c.detruire();
      vive.current = null;
    };
  }, [passage]);

  const surPointeur = (e: PointeurReact<HTMLDivElement>) => {
    if (e.type === "pointerdown") {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      vive.current?.survoler(null);
      vive.current?.tirer(e.clientX);
    } else if (e.type === "pointermove") {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) vive.current?.tirer(e.clientX);
      else if (e.pointerType === "mouse") vive.current?.survoler(e.clientX);
    } else if (e.type === "pointerleave") vive.current?.survoler(null);
    else vive.current?.lacher();
  };

  const surTouche = (e: ToucheReact) => {
    const c = vive.current;
    const gestes: Partial<Record<string, () => void>> = {
      ArrowLeft: () => c?.pousser(e.repeat ? -2 * PAS_MS : -PAS_MS),
      ArrowRight: () => c?.pousser(e.repeat ? 2 * PAS_MS : PAS_MS),
      PageDown: () => c?.pousser(-GRAND_PAS_MS),
      PageUp: () => c?.pousser(GRAND_PAS_MS),
      Home: () => c?.aller(0),
      End: () => c?.aller(1),
      Enter: () => c?.lacher(),
    };
    const geste = gestes[e.key];
    if (!geste) return;
    e.preventDefault();
    e.stopPropagation();
    geste();
  };

  const brin = (nom: string) => (
    <g className={nom}>
      <path className="ombre" />
      <path className="ame" />
      <path className="tors" stroke={`url(#${motif})`} />
    </g>
  );

  return (
    <div
      ref={racine}
      className="corde"
      onPointerDown={surPointeur}
      onPointerMove={surPointeur}
      onPointerUp={surPointeur}
      onPointerCancel={surPointeur}
      onPointerLeave={surPointeur}
    >
      <svg className="brin" aria-hidden="true">
        <defs>
          <pattern id={motif} width="7" height="14" patternUnits="userSpaceOnUse">
            <path d="M-3 14L4 0M4 14L11 0" stroke="#4a3520" strokeOpacity=".5" strokeWidth="1.7" />
          </pattern>
        </defs>
        {brin("vu")}
        {brin("retard")}
        {brin("avenir")}
      </svg>
      <i className="poulie g" />
      <i className="poulie d" />
      <span className="bout g">{heure(passage.debut_ms)}</span>
      <span className="bout d">{heure(passage.fin_ms)}</span>
      <span className="bulle" hidden />
      <div className="repere direct">
        <Ampoule />
        <span className="dit" />
      </div>
      <div className="repere moi">
        <i className="pince" />
        {/* Une pince à linge que l'on fait glisser : c'est le curseur de lecture. */}
        <div
          className="prise"
          role="slider"
          tabIndex={0}
          aria-label="Votre position dans le programme"
          aria-valuemin={0}
          aria-valuemax={0}
          aria-valuenow={0}
          onKeyDown={surTouche}
        />
        <span className="dit" />
      </div>
    </div>
  );
}
