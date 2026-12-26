/** Le peintre WebGL : le mur éclairé par ses lampes, le ciel, les télés, les gens. */
import { CHAINES, parChaine } from "../api/chaines";
import { type ChaineId } from "../api/types";
import { type Camera, projeter } from "./camera";
import { type Cadre } from "./contrat";
import { type Pli } from "./disposition";
import { type Lumiere } from "./lumiere";
import { adresse, type Facade, type Monde, type Pres } from "./mondes";
import { APLAT, CALQUE, CIEL, MUR, RANGER, VIGNETTE } from "./nuanceurs";
import { type Peintre, serrer, type Tableau, type Vignette } from "./rendu";
import { BANDE, enjamber, FENETRE } from "./silhouettes";

/** Le noir de la nuit, sous les fondus. */
const NUIT: Lumiere = [11 / 255, 15 / 255, 19 / 255];

interface Programme {
  programme: WebGLProgram;
  u: Record<string, WebGLUniformLocation>;
}

interface Decor {
  fond: WebGLTexture;
  lumieres: WebGLTexture[];
}

interface Image {
  texture: WebGLTexture;
  serrage: number;
}

interface Fenetre {
  avant: Image | null;
  apres: Image | null;
  gens: WebGLTexture | null;
}

const SANS_PLI: Pli = { debut: 1e6, fin: 1e6, finVoulue: 1e6 };

const verifier = <T>(objet: T | null): T => {
  // une création refusée veut dire que le contexte est perdu : le moteur recommencera à son retour
  if (objet === null) throw new Error("La carte graphique ne répond plus.");
  return objet;
};

const compiler = (
  g: WebGL2RenderingContext,
  { sommets, pixels }: { sommets: string; pixels: string },
): Programme => {
  const programme = g.createProgram();
  for (const [genre, source] of [
    [g.VERTEX_SHADER, sommets],
    [g.FRAGMENT_SHADER, pixels],
  ] as const) {
    const s = verifier(g.createShader(genre));
    g.shaderSource(s, source);
    g.compileShader(s);
    g.attachShader(programme, s);
    g.deleteShader(s);
  }
  g.linkProgram(programme);
  if (!g.getProgramParameter(programme, g.LINK_STATUS))
    throw new Error(g.getProgramInfoLog(programme) ?? "Programme graphique refusé.");
  const u: Programme["u"] = {};
  const n = g.getProgramParameter(programme, g.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < n; i++) {
    const info = g.getActiveUniform(programme, i);
    const lieu = info && g.getUniformLocation(programme, info.name);
    if (lieu) u[info.name] = lieu;
  }
  return { programme, u };
};

export class PeintreWebGL implements Peintre {
  private readonly g: WebGL2RenderingContext;
  private readonly fichiers: Map<string, Promise<Blob>>;
  private readonly programmes;
  private readonly noir: WebGLTexture;
  private readonly decors = new Map<Monde, Decor>();
  private readonly chargements = new Map<Monde, Promise<void>>();
  private readonly fenetres: Record<ChaineId, Fenetre>;

  /** `fichiers` garde les images compressées : un décor libéré revient sans repasser par le réseau. */
  constructor(g: WebGL2RenderingContext, fichiers: Map<string, Promise<Blob>>) {
    this.g = g;
    this.fichiers = fichiers;
    this.programmes = {
      mur: compiler(g, MUR),
      ciel: compiler(g, CIEL),
      vignette: compiler(g, VIGNETTE),
      calque: compiler(g, CALQUE),
      aplat: compiler(g, APLAT),
      ranger: compiler(g, RANGER),
    };
    this.noir = this.texture(1, 1, g.RGBA8);
    this.fenetres = parChaine(() => ({ avant: null, apres: null, gens: null }));
    g.bindVertexArray(g.createVertexArray());
    g.disable(g.DEPTH_TEST);
    g.enable(g.BLEND);
  }

  charger(monde: Monde): Promise<void> {
    let c = this.chargements.get(monde);
    if (!c) {
      c = this.assembler(monde);
      this.chargements.set(monde, c);
      c.catch(() => this.chargements.delete(monde));
    }
    return c;
  }

  estPret(monde: Monde): boolean {
    return this.decors.has(monde);
  }

  liberer(monde: Monde): void {
    this.chargements.delete(monde);
    const d = this.decors.get(monde);
    if (!d) return;
    this.decors.delete(monde);
    for (const t of [d.fond, ...d.lumieres]) this.g.deleteTexture(t);
  }

  vignette(chaine: ChaineId, image: Vignette | null): void {
    const { g } = this;
    const f = this.fenetres[chaine];
    if (f.avant) g.deleteTexture(f.avant.texture);
    if (!image && f.apres) g.deleteTexture(f.apres.texture);
    f.avant = image ? f.apres : null;
    f.apres = image && { texture: this.depuis(image.toile, true), serrage: image.serrage };
  }

  gens(chaine: ChaineId, bande: HTMLCanvasElement): void {
    const f = this.fenetres[chaine];
    this.g.deleteTexture(f.gens);
    f.gens = this.depuis(bande, false);
  }

  peindre(t: Tableau): void {
    const { g } = this;
    const l = Math.round(t.ecran.l * t.densite);
    const h = Math.round(t.ecran.h * t.densite);
    if (g.canvas.width !== l || g.canvas.height !== h) {
      g.canvas.width = l;
      g.canvas.height = h;
    }
    g.viewport(0, 0, l, h);
    g.clearColor(0, 0, 0, 0);
    g.clear(g.COLOR_BUFFER_BIT);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    if (t.facade && this.decors.has(t.facade.monde)) this.peindreFacade(t, t.facade);
    if (t.pres && this.decors.has(t.pres.monde)) {
      const { monde, camera, disposition, lampes, opacite } = t.pres;
      // dans le cadre du film, la fenêtre de près n'a rien à peindre : c'est la façade qui s'y efface
      this.effacer(t, projeter(disposition.image, camera), opacite);
      this.mur(t, monde, camera, lampes, opacite, disposition.pliX, disposition.pliY);
    }
    const tout = { x: 0, y: 0, ...t.ecran };
    if (t.effacement > 0) this.effacer(t, tout, t.effacement);
    if (t.rideau > 0) this.nuit(t, tout, t.rideau);
  }

  replier(): void {
    this.g.canvas.width = this.g.canvas.height = 1;
    for (const id of CHAINES) this.vignette(id, null);
  }

  detruire(): void {
    const { g } = this;
    for (const monde of [...this.decors.keys()]) this.liberer(monde);
    for (const id of CHAINES) {
      this.vignette(id, null);
      g.deleteTexture(this.fenetres[id].gens);
    }
    g.deleteTexture(this.noir);
    for (const p of Object.values(this.programmes)) g.deleteProgram(p.programme);
    g.canvas.width = g.canvas.height = 1;
  }

  private peindreFacade(t: Tableau, f: NonNullable<Tableau["facade"]>): void {
    this.ciel(t, f.monde, f.camera);
    for (const id of CHAINES) this.tele(t, f, id);
    this.mur(t, f.monde, f.camera, f.lampes, 1, SANS_PLI, SANS_PLI);
  }

  private ciel(t: Tableau, monde: Facade, camera: Camera): void {
    const u = this.debuter(t, "ciel");
    const { g } = this;
    this.viser(u, camera);
    for (const [i, nom] of (["haut", "milieu", "bas"] as const).entries()) {
      const c = t.ciel.couleurs[i] ?? [0, 0, 0];
      g.uniform3f(u[nom] ?? null, c[0] / 255, c[1] / 255, c[2] / 255);
    }
    const { haut, milieu, toit } = monde.horizon;
    g.uniform3f(u.paliers ?? null, haut, milieu, toit);
    g.uniform1f(u.etoiles ?? null, Math.max(0, 1 - t.ciel.dome / 0.75) * 0.75);
    // seulement la bande de ciel : le reste de l'écran, c'est le mur
    const bas = Math.min(t.ecran.h, Math.max(0, (toit + 24) * camera.k + camera.y));
    g.enable(g.SCISSOR_TEST);
    const mur = Math.round((t.ecran.h - bas) * t.densite);
    g.scissor(0, mur, g.canvas.width, g.canvas.height - mur);
    g.drawArrays(g.TRIANGLES, 0, 3);
    g.disable(g.SCISSOR_TEST);
  }

  private tele(t: Tableau, f: NonNullable<Tableau["facade"]>, id: ChaineId): void {
    const { g } = this;
    const { fondu, ouverture, ombre, approche } = f.fenetres[id];
    this.oublierAvant(id, fondu);
    const { avant, apres, gens } = this.fenetres[id];
    const image = projeter(f.monde.fenetres[id].image, f.camera);
    if (image.x > t.ecran.l || image.x + image.l < 0 || image.y > t.ecran.h) return;
    if (image.y + image.h < 0) return;
    if (ouverture < 1) {
      const u = this.debuter(t, "vignette");
      // un peu plus grande que son cadre : aucun jour entre l'image et le montant
      const m = 3 * f.camera.k;
      const cadre = { x: image.x - m, y: image.y - m, l: image.l + 2 * m, h: image.h + 2 * m };
      this.cadre(u, cadre);
      const [mx, my] = [m / cadre.l, m / cadre.h];
      g.uniform4f(u.cadrage ?? null, mx, my, 1 - 2 * mx, 1 - 2 * my);
      this.lier(u, "avant", 0, avant?.texture ?? this.noir);
      this.lier(u, "apres", 1, apres?.texture ?? this.noir);
      g.uniform2f(
        u.serrages ?? null,
        serrer(avant?.serrage ?? 1, approche),
        serrer(apres?.serrage ?? 1, approche),
      );
      g.uniform1f(u.fondu ?? null, fondu);
      g.uniform1f(u.ombre ?? null, ombre);
      g.uniform1f(u.opacite ?? null, 1 - ouverture);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    }
    const { opacite, echelle, baisse } = enjamber(approche);
    if (gens && opacite > 0) {
      const u = this.debuter(t, "calque");
      const unite = image.l / FENETRE.l;
      const cx = image.x + image.l / 2;
      const cy = image.y + image.h / 2;
      const h = (BANDE.haut + BANDE.sous) * unite;
      const y = image.y + image.h - BANDE.haut * unite;
      this.cadre(u, {
        x: cx + (image.x - cx) * echelle,
        y: cy + (y - cy) * echelle + baisse * image.h,
        l: image.l * echelle,
        h: h * echelle,
      });
      this.lier(u, "image", 0, gens);
      g.uniform1f(u.opacite ?? null, opacite);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    }
  }

  /** Le fondu fini, l'image d'avant ne sert plus : à dix fenêtres, la garder doublerait leur mémoire. */
  private oublierAvant(id: ChaineId, fondu: number): void {
    const f = this.fenetres[id];
    if (fondu < 1 || !f.avant) return;
    this.g.deleteTexture(f.avant.texture);
    f.avant = null;
  }

  private mur(
    t: Tableau,
    monde: Facade | Pres,
    camera: Camera,
    lampes: Record<string, Lumiere>,
    opacite: number,
    pliX: Pli,
    pliY: Pli,
  ): void {
    const decor = this.decors.get(monde);
    if (!decor || opacite <= 0) return;
    const { g } = this;
    const u = this.debuter(t, "mur");
    this.viser(u, camera);
    this.lier(u, "fond", 0, decor.fond);
    for (const [i, nom] of (["A", "B", "C", "D"] as const).entries()) {
      this.lier(u, `carte${nom}`, i + 1, decor.lumieres[i] ?? this.noir);
      const matrice = new Float32Array(12);
      for (const [j, canal] of (monde.lumieres[i]?.canaux ?? []).entries()) {
        const c = lampes[canal.nom] ?? [0, 0, 0];
        matrice.set([c[0] * canal.gain, c[1] * canal.gain, c[2] * canal.gain], j * 3);
      }
      g.uniformMatrix4x3fv(u[`lampes${nom}`] ?? null, false, matrice);
    }
    g.uniform4f(
      u.bords ?? null,
      monde.margeX,
      monde.margeHaut,
      monde.l + 2 * monde.margeX,
      monde.h + monde.margeHaut + monde.margeBas,
    );
    // au-dessus de la façade, il n'y a que du ciel ; autour de la fenêtre de près, du crépi nu
    const haut = "image" in monde ? 0.6 * (monde.image.y + monde.margeHaut) : 1;
    g.uniform4f(u.reflets ?? null, monde.margeX, haut, monde.margeX, monde.margeBas / 2);
    g.uniform3f(u.pliX ?? null, pliX.debut, pliX.fin, pliX.finVoulue);
    g.uniform3f(u.pliY ?? null, pliY.debut, pliY.fin, pliY.finVoulue);
    g.uniform1f(u.opacite ?? null, opacite);
    g.drawArrays(g.TRIANGLES, 0, 3);
  }

  /** Rend la toile transparente dans ce cadre : on voit ce qui est derrière. */
  private effacer(t: Tableau, cadre: Cadre, opacite: number): void {
    const { g } = this;
    g.blendFunc(g.ZERO, g.ONE_MINUS_SRC_ALPHA);
    this.nuit(t, cadre, opacite);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
  }

  private nuit(t: Tableau, cadre: Cadre, opacite: number): void {
    const { g } = this;
    const u = this.debuter(t, "aplat");
    this.cadre(u, cadre);
    g.uniform4f(
      u.couleur ?? null,
      NUIT[0] * opacite,
      NUIT[1] * opacite,
      NUIT[2] * opacite,
      opacite,
    );
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }

  private debuter(t: Tableau, nom: keyof PeintreWebGL["programmes"]): Programme["u"] {
    const { programme, u } = this.programmes[nom];
    this.g.useProgram(programme);
    this.g.uniform2f(u.ecran ?? null, t.ecran.l, t.ecran.h);
    return u;
  }

  private viser(u: Programme["u"], c: Camera): void {
    this.g.uniform3f(u.camera ?? null, c.x, c.y, c.k);
  }

  private cadre(u: Programme["u"], r: Cadre): void {
    this.g.uniform4f(u.cadre ?? null, r.x, r.y, r.l, r.h);
  }

  private lier(u: Programme["u"], nom: string, unite: number, texture: WebGLTexture): void {
    const { g } = this;
    g.activeTexture(g.TEXTURE0 + unite);
    g.bindTexture(g.TEXTURE_2D, texture);
    g.uniform1i(u[nom] ?? null, unite);
  }

  private texture(l: number, h: number, format: number, niveaux = 1): WebGLTexture {
    const { g } = this;
    const t = g.createTexture();
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, t);
    g.texStorage2D(g.TEXTURE_2D, niveaux, format, l, h);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.texParameteri(
      g.TEXTURE_2D,
      g.TEXTURE_MIN_FILTER,
      niveaux > 1 ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR,
    );
    return t;
  }

  /** Une image vue de très petite à très grande a besoin de ses réductions ; le reste, d'un seul niveau. */
  private depuis(image: HTMLCanvasElement, reductions: boolean): WebGLTexture {
    const { g } = this;
    const { width: l, height: h } = image;
    const niveaux = reductions ? Math.floor(Math.log2(Math.max(l, h))) + 1 : 1;
    const t = this.texture(l, h, g.RGBA8, niveaux);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, g.RGBA, g.UNSIGNED_BYTE, image);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (reductions) g.generateMipmap(g.TEXTURE_2D);
    return t;
  }

  private async assembler(monde: Monde): Promise<void> {
    const { fond, lumieres } = monde;
    const noms = [
      fond.couleurs,
      fond.alpha,
      ...lumieres.flatMap((t) => t.canaux.map((c) => c.fichier)),
    ];
    for (const nom of noms) void this.fichier(nom).catch(() => undefined); // tout part en même temps
    const faites: WebGLTexture[] = [];
    try {
      faites.push(
        await this.empiler(fond.taille, this.g.RGBA8, [
          { fichier: fond.couleurs, masque: [true, true, true, false] },
          { fichier: fond.alpha, masque: [false, false, false, true] },
        ]),
      );
      for (const { taille, canaux } of lumieres) {
        const formats = [this.g.R8, this.g.RG8, this.g.RGBA8, this.g.RGBA8];
        faites.push(
          await this.empiler(
            taille,
            formats[canaux.length - 1] ?? this.g.RGBA8,
            canaux.map((c, i) => ({
              fichier: c.fichier,
              masque: [0, 1, 2, 3].map((j) => j === i),
            })),
          ),
        );
      }
    } catch (erreur) {
      for (const t of faites) this.g.deleteTexture(t);
      throw erreur;
    }
    const [texture, ...reste] = faites;
    if (!texture || !this.chargements.has(monde)) {
      // libéré pendant qu'il chargeait
      for (const t of faites) this.g.deleteTexture(t);
      return;
    }
    this.decors.set(monde, { fond: texture, lumieres: reste });
  }

  /** Range chaque image dans les canaux que dit son masque. Une seule image décodée à la fois en mémoire. */
  private async empiler(
    taille: number[],
    format: number,
    couches: { fichier: string; masque: boolean[] }[],
  ): Promise<WebGLTexture> {
    const { g } = this;
    const [l = 1, h = 1] = taille;
    const cible = this.texture(l, h, format);
    const tampon = g.createFramebuffer();
    for (const { fichier, masque } of couches) {
      const image = await createImageBitmap(await this.fichier(fichier));
      const source = this.texture(image.width, image.height, g.RGBA8);
      g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, g.RGBA, g.UNSIGNED_BYTE, image);
      image.close();
      const { programme, u } = this.programmes.ranger;
      g.useProgram(programme);
      this.lier(u, "image", 0, source);
      const gris = !(masque[0] && masque[1]);
      g.uniform1f(u.gris ?? null, gris ? 1 : 0);
      g.bindFramebuffer(g.FRAMEBUFFER, tampon);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, cible, 0);
      g.viewport(0, 0, l, h);
      g.disable(g.BLEND);
      g.colorMask(masque[0] ?? false, masque[1] ?? false, masque[2] ?? false, masque[3] ?? false);
      g.drawArrays(g.TRIANGLES, 0, 3);
      g.colorMask(true, true, true, true);
      g.enable(g.BLEND);
      g.bindFramebuffer(g.FRAMEBUFFER, null);
      g.deleteTexture(source);
    }
    g.deleteFramebuffer(tampon);
    return cible;
  }

  private fichier(nom: string): Promise<Blob> {
    let f = this.fichiers.get(nom);
    if (!f) {
      f = fetch(adresse(nom)).then((r) => {
        if (!r.ok) throw new Error(`${nom} : ${r.status}`);
        return r.blob();
      });
      this.fichiers.set(nom, f);
      f.catch(() => this.fichiers.delete(nom));
    }
    return f;
  }
}
