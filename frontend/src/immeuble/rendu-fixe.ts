/** Le peintre sans WebGL : une image de l'immeuble, de jour ou de nuit, et les télés dessinées derrière. */
import { CHAINES } from "../api/chaines";
import { type ChaineId } from "../api/types";
import { projeter } from "./camera";
import { estJour } from "./ciel";
import { type Cadre } from "./contrat";
import { adresse, type Facade, type Monde } from "./mondes";
import { type Peintre, serrer, type Tableau, type Vignette } from "./rendu";
import { BANDE, FENETRE } from "./silhouettes";

const NUIT = "#0b0f13";

const charger = async (url: string): Promise<HTMLImageElement> => {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
};

const copier = (toile: HTMLCanvasElement): HTMLCanvasElement => {
  const copie = document.createElement("canvas");
  copie.width = toile.width;
  copie.height = toile.height;
  copie.getContext("2d")?.drawImage(toile, 0, 0);
  return copie;
};

export class PeintreFixe implements Peintre {
  private readonly c: CanvasRenderingContext2D;
  private readonly toile: HTMLCanvasElement;
  private readonly relais: HTMLCanvasElement | null = null;
  private readonly immeubles = new Map<Monde, { jour: HTMLImageElement; nuit: HTMLImageElement }>();
  private readonly images = new Map<ChaineId, Vignette>();
  private readonly bandes = new Map<ChaineId, HTMLCanvasElement>();

  constructor(toile: HTMLCanvasElement) {
    let c = toile.getContext("2d");
    this.toile = toile;
    if (!c) {
      // la toile a déjà servi à WebGL : elle ne peut plus dessiner autrement, une autre prend sa place
      this.relais = toile.cloneNode() as HTMLCanvasElement;
      this.relais.removeAttribute("id");
      this.relais.style.visibility = "visible";
      toile.after(this.relais);
      toile.style.opacity = "0"; // elle peut être restée toute blanche, et se verrait par les fenêtres
      this.toile = this.relais;
      c = this.relais.getContext("2d");
    }
    if (!c) throw new Error("Pas de dessin en deux dimensions.");
    this.c = c;
  }

  async charger(monde: Monde): Promise<void> {
    if (!("fixes" in monde) || this.immeubles.has(monde)) return;
    const { fixes } = monde as Facade;
    const [jour, nuit] = await Promise.all([
      charger(adresse(fixes.jour)),
      charger(adresse(fixes.nuit)),
    ]);
    this.immeubles.set(monde, { jour, nuit });
  }

  estPret(monde: Monde): boolean {
    return !("fixes" in monde) || this.immeubles.has(monde);
  }

  liberer(monde: Monde): void {
    this.immeubles.delete(monde);
  }

  vignette(chaine: ChaineId, image: Vignette | null): void {
    if (image) this.images.set(chaine, { ...image, toile: copier(image.toile) });
    else this.images.delete(chaine);
  }

  gens(chaine: ChaineId, bande: HTMLCanvasElement): void {
    this.bandes.set(chaine, copier(bande));
  }

  peindre(t: Tableau): void {
    const { c, toile } = this;
    const l = Math.round(t.ecran.l * t.densite);
    const h = Math.round(t.ecran.h * t.densite);
    if (toile.width !== l) toile.width = l;
    if (toile.height !== h) toile.height = h;
    c.setTransform(t.densite, 0, 0, t.densite, 0, 0);
    c.clearRect(0, 0, t.ecran.l, t.ecran.h);
    if (t.effacement < 1) {
      if (t.facade) this.facade(t, t.facade);
      if (t.pres) this.pres(t, t.pres);
    }
    c.globalAlpha = t.rideau;
    c.fillStyle = NUIT;
    c.fillRect(0, 0, t.ecran.l, t.ecran.h);
    c.globalAlpha = 1;
  }

  replier(): void {
    this.toile.width = this.toile.height = 1;
  }

  detruire(): void {
    this.relais?.remove();
    this.replier();
  }

  private facade(t: Tableau, { monde, camera, fenetres }: NonNullable<Tableau["facade"]>): void {
    const { c } = this;
    const k = camera.k;
    const { haut, milieu, toit } = monde.horizon;
    const degrade = c.createLinearGradient(0, camera.y + haut * k, 0, camera.y + toit * k);
    const teinte = (i: 0 | 1 | 2): string => `rgb(${t.ciel.couleurs[i].map(Math.round).join(" ")})`;
    degrade.addColorStop(0, teinte(0));
    degrade.addColorStop((milieu - haut) / (toit - haut), teinte(1));
    degrade.addColorStop(1, teinte(2));
    c.fillStyle = degrade;
    c.fillRect(0, 0, t.ecran.l, camera.y + (toit + 24) * k);

    for (const id of CHAINES) {
      const r = projeter(monde.fenetres[id].image, camera);
      const { ouverture, ombre, approche } = fenetres[id];
      if (ouverture < 1) {
        c.globalAlpha = 1 - ouverture;
        c.fillStyle = NUIT;
        c.fillRect(r.x - 3 * k, r.y - 3 * k, r.l + 6 * k, r.h + 6 * k);
        const image = this.images.get(id);
        if (image) {
          const { toile } = image;
          const z = serrer(image.serrage, approche);
          const [l, h] = [toile.width / z, toile.height / z];
          const [x, y] = [(toile.width - l) / 2, (toile.height - h) / 2];
          c.drawImage(toile, x, y, l, h, r.x, r.y, r.l, r.h);
        }
        c.globalAlpha *= ombre;
        c.fillRect(r.x, r.y, r.l, r.h);
        c.globalAlpha = 1;
      }
      const u = r.l / FENETRE.l;
      const h = (BANDE.haut + BANDE.sous) * u;
      this.poser(this.bandes.get(id), { ...r, y: r.y + r.h - BANDE.haut * u, h });
    }

    const images = this.immeubles.get(monde);
    const mur = {
      x: camera.x - monde.margeX * k,
      y: camera.y - monde.margeHaut * k,
      l: (monde.l + 2 * monde.margeX) * k,
      h: (monde.h + monde.margeHaut + monde.margeBas) * k,
    };
    // comme en WebGL : au-delà du mur peint, sa marge se reflète ; ici une fois, puis la nuit
    const image = estJour(t.ciel) ? images?.jour : images?.nuit;
    const marge = monde.margeX * k;
    this.poser(image, mur);
    for (const [bord, sens] of [
      [mur.x, -1],
      [mur.x + mur.l, 1],
    ] as const) {
      if (bord <= 0 || bord >= t.ecran.l) continue;
      c.save();
      c.beginPath();
      c.rect(bord, 0, sens * marge, t.ecran.h);
      c.clip();
      c.translate(2 * bord, 0);
      c.scale(-1, 1);
      this.poser(image, mur);
      c.restore();
      c.fillStyle = NUIT;
      c.fillRect(bord + sens * marge, 0, sens * t.ecran.l, t.ecran.h);
    }
  }

  /** La fenêtre de près, en aplats : un mur, un cadre à la chaux, un volet pour porter les textes. */
  private pres(t: Tableau, { camera, disposition }: NonNullable<Tableau["pres"]>): void {
    const { c } = this;
    const image = projeter(disposition.image, camera);
    const volet = projeter(disposition.volet, camera);
    const bord = 14 * camera.k;
    c.fillStyle = estJour(t.ciel) ? "#84553f" : "#4a382c";
    c.fillRect(0, 0, t.ecran.l, t.ecran.h);
    c.fillStyle = "#cdbfa6";
    c.fillRect(image.x - bord, image.y - bord, image.l + 2 * bord, image.h + 2 * bord);
    c.fillStyle = "#0d2c4a";
    c.fillRect(volet.x, volet.y, volet.l, volet.h);
    c.clearRect(image.x, image.y, image.l, image.h);
  }

  private poser(image: CanvasImageSource | undefined, r: Cadre): void {
    if (image) this.c.drawImage(image, r.x, r.y, r.l, r.h);
  }
}
