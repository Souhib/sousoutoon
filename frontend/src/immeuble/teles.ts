/** L'état des cinq télés : ce qu'elles montrent, la lumière qu'elles jettent, et qui les regarde. */
import { CHAINES, type ChaineId, type Couleur } from "../api/types";
import { type EtatTele } from "./contrat";
import { lineaire, type Lumiere } from "./lumiere";
import { parChaine } from "./mondes";
import { type Peintre, type Vignette } from "./rendu";
import { BANDE, Canape, FENETRE, HAUTEUR } from "./silhouettes";

const VIGNETTE = { l: 960, h: 540 };
const FONDU_MS = 700;
/** Une télé dont on ne connaît pas encore l'image : une lueur grise, comme à travers un voilage. */
const LUEUR_INCONNUE: Lumiere = [0.16, 0.17, 0.2];

/** Rapproche `v` de `but` : même allure quel que soit le rythme des images. */
const glisser = (v: number, but: number, ms: number, tau: number): number => {
  const suite = but + (v - but) * Math.exp(-ms / tau);
  return Math.abs(suite - but) < 0.002 ? but : suite;
};

const toile2d = (l: number, h: number): CanvasRenderingContext2D => {
  const toile = document.createElement("canvas");
  toile.width = l;
  toile.height = h;
  const c = toile.getContext("2d", { willReadFrequently: l * h < 2000 });
  if (!c) throw new Error("Pas de dessin en deux dimensions.");
  c.imageSmoothingQuality = "high";
  return c;
};

/**
 * Pose l'image entière dans du 16:9, comme le fera la vidéo : un film large y garde ses bandes noires.
 */
const cadrerImage = (c: CanvasRenderingContext2D, image: HTMLImageElement): Vignette => {
  const [kl, kh] = [VIGNETTE.l / image.naturalWidth, VIGNETTE.h / image.naturalHeight];
  const k = Math.min(kl, kh);
  const [l, h] = [image.naturalWidth * k, image.naturalHeight * k];
  c.fillRect(0, 0, VIGNETTE.l, VIGNETTE.h);
  c.drawImage(image, (VIGNETTE.l - l) / 2, (VIGNETTE.h - h) / 2, l, h);
  const serrage = Math.max(kl, kh) / k;
  // un cheveu de plus, sinon le bord flou de la bande se verrait encore
  return { toile: c.canvas, serrage: serrage > 1.002 ? serrage * 1.01 : 1 };
};

/** La couleur moyenne d'une image, quand le serveur ne l'a pas donnée. */
const moyenne = (image: HTMLImageElement): Lumiere => {
  const [l, h] = [32, 18];
  const c = toile2d(l, h);
  c.drawImage(image, 0, 0, l, h);
  const { data } = c.getImageData(0, 0, l, h);
  const somme = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    const p = lineaire([data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0]);
    for (const j of [0, 1, 2] as const) somme[j] = (somme[j] ?? 0) + p[j] / (l * h);
  }
  return [somme[0] ?? 0, somme[1] ?? 0, somme[2] ?? 0];
};

interface Tele {
  /** L'image demandée, et celle qui est posée dans la fenêtre. */
  voulue: string | null;
  posee: string | null;
  couleur: Couleur | null;
  /** Lumière tirée de l'image, à défaut de `couleur`. */
  deduite: Lumiere | null;
  lumiere: Lumiere;
  fondu: number;
  gain: number;
  ombre: number;
  canape: Canape;
  gensEnMouvement: boolean;
}

export class Teles {
  private readonly teles: Record<ChaineId, Tele>;
  private peintre: Peintre | null;
  private readonly reveiller: () => void;
  private readonly bande: CanvasRenderingContext2D;
  private readonly vignette = toile2d(VIGNETTE.l, VIGNETTE.h);
  private visee: ChaineId | null = null;
  private video: { chaine: ChaineId; couleur: Couleur } | null = null;
  /** Quand la façade est cachée, on note les images à venir sans les charger. */
  private actives = true;

  constructor(peintre: Peintre | null, reveiller: () => void) {
    this.peintre = peintre;
    this.reveiller = reveiller;
    this.bande = toile2d(FENETRE.l * 6, (BANDE.haut + BANDE.sous) * 6);
    this.teles = parChaine((id) => ({
      voulue: null,
      posee: null,
      couleur: null,
      deduite: null,
      lumiere: LUEUR_INCONNUE,
      fondu: 1,
      gain: 1,
      ombre: 0,
      canape: new Canape(id),
      gensEnMouvement: true,
    }));
  }

  /** Repart avec un peintre neuf (contexte revenu, écran tourné), ou sans peintre. */
  confier(peintre: Peintre | null, debout: boolean): void {
    this.peintre = peintre;
    for (const id of CHAINES) {
      const t = this.teles[id];
      t.posee = null;
      t.gensEnMouvement = true;
      // sur téléphone, les quatre petites fenêtres ont des gens plus petits
      t.canape.hauteur = debout && id !== "films" ? HAUTEUR.petite : HAUTEUR.grande;
      this.charger(id);
    }
  }

  activer(oui: boolean): void {
    if (oui === this.actives) return;
    this.actives = oui;
    if (oui) for (const id of CHAINES) this.charger(id);
  }

  /** Oublie les images posées : leur mémoire vient d'être rendue. */
  oublier(): void {
    for (const id of CHAINES) this.teles[id].posee = null;
  }

  regler(id: ChaineId, etat: Partial<EtatTele>): void {
    const t = this.teles[id];
    if (etat.couleur !== undefined) t.couleur = etat.couleur;
    if (etat.tetes !== undefined) {
      t.canape.asseoir(etat.tetes);
      t.gensEnMouvement = true;
    }
    if (etat.image !== undefined && etat.image !== t.voulue) {
      t.voulue = etat.image;
      this.charger(id);
    }
    this.reveiller();
  }

  viser(id: ChaineId | null): void {
    this.visee = id;
    this.reveiller();
  }

  /** La couleur de la vidéo qui joue l'emporte sur celle de l'image fixe. */
  eclairer(chaine: ChaineId, couleur: Couleur | null): void {
    this.video = couleur && { chaine, couleur };
    this.reveiller();
  }

  de(id: ChaineId): Readonly<Pick<Tele, "lumiere" | "gain" | "ombre" | "fondu">> {
    return this.teles[id];
  }

  /** L'image de cette chaîne est-elle posée (ou n'y en a-t-il aucune à attendre) ? */
  estPosee(id: ChaineId): boolean {
    const t = this.teles[id];
    return t.posee === t.voulue;
  }

  /** Fait passer le temps ; dit ce qui bouge encore. `lumiere` seule peut se contenter de peu d'images. */
  avancer(ms: number): { images: boolean; lumiere: boolean } {
    let images = false;
    let lumiere = false;
    for (const id of CHAINES) {
      const t = this.teles[id];
      if (t.fondu < 1) {
        t.fondu = Math.min(1, t.fondu + ms / FONDU_MS);
        images = true;
      }
      const gain = !this.visee ? 1 : id === this.visee ? 1.35 : 0.42;
      const ombre = !this.visee || id === this.visee ? 0 : 0.5;
      if (t.gain !== gain || t.ombre !== ombre) {
        t.gain = glisser(t.gain, gain, ms, 70);
        t.ombre = glisser(t.ombre, ombre, ms, 90);
        images = true;
      }
      const enVideo = this.video?.chaine === id;
      const but = this.lumiereDe(id);
      const tau = enVideo ? 70 : 220;
      const l = t.lumiere;
      if (l[0] !== but[0] || l[1] !== but[1] || l[2] !== but[2]) {
        t.lumiere = [
          glisser(l[0], but[0], ms, tau),
          glisser(l[1], but[1], ms, tau),
          glisser(l[2], but[2], ms, tau),
        ];
        lumiere = true;
      }
      if (t.gensEnMouvement && this.peintre && this.actives) {
        t.gensEnMouvement = t.canape.avancer(ms);
        t.canape.peindre(this.bande);
        this.peintre.gens(id, this.bande.canvas);
        images = true;
      }
    }
    return { images, lumiere };
  }

  /** Saute à l'état final : pas de fondu quand personne n'a vu le début. */
  aboutir(): void {
    for (const id of CHAINES) {
      const t = this.teles[id];
      t.fondu = 1;
      t.lumiere = this.lumiereDe(id);
      if (t.gensEnMouvement) t.canape.avancer(5000);
    }
  }

  private lumiereDe(id: ChaineId): Lumiere {
    if (this.video?.chaine === id) return lineaire(this.video.couleur);
    const { couleur, deduite } = this.teles[id];
    return couleur ? lineaire(couleur) : (deduite ?? LUEUR_INCONNUE);
  }

  private charger(id: ChaineId): void {
    const t = this.teles[id];
    const url = t.voulue;
    if (!this.peintre || !this.actives || url === t.posee) return;
    if (url === null) {
      this.poser(id, null, null);
      return;
    }
    const image = new Image();
    image.src = url;
    image.decode().then(
      () => {
        // entre-temps, une autre image a pu être demandée, ou la façade se cacher
        if (t.voulue === url && t.posee !== url && this.actives) this.poser(id, url, image);
      },
      () => undefined, // image introuvable : la précédente reste, la suivante viendra
    );
  }

  private poser(id: ChaineId, url: string | null, image: HTMLImageElement | null): void {
    const t = this.teles[id];
    this.peintre?.vignette(id, image && cadrerImage(this.vignette, image));
    t.deduite = image && !t.couleur ? moyenne(image) : null;
    // Rien avant elle : un fondu partirait du noir.
    t.fondu = image && t.posee !== null ? 0 : 1;
    t.posee = url;
    this.reveiller();
  }
}
