/** Sur téléphone la façade défile. Le doigt pousse l'élément défileur ; la caméra lit où il en est. */

export class Defilement {
  /** Donne sa hauteur au défileur, qui n'a sinon rien à faire défiler. */
  private readonly cale = document.createElement("div");
  private readonly defileur: HTMLElement;
  private readonly ecoute: () => void;

  constructor(defileur: HTMLElement, auMouvement: () => void) {
    this.defileur = defileur;
    this.cale.setAttribute("aria-hidden", "true");
    this.cale.style.cssText =
      "position:absolute;top:0;left:0;width:1px;height:0;visibility:hidden;pointer-events:none";
    if (getComputedStyle(defileur).position === "static") defileur.style.position = "relative";
    defileur.append(this.cale);
    this.ecoute = auMouvement;
    defileur.addEventListener("scroll", this.ecoute, { passive: true });
  }

  get position(): number {
    return this.defileur.scrollTop;
  }

  set hauteur(px: number) {
    this.cale.style.height = `${Math.round(px)}px`;
  }

  /** Amène la bande `haut`-`bas` de la façade à l'écran, si elle n'y est pas déjà. */
  montrer(haut: number, bas: number, hauteurEcran: number): void {
    const { position } = this;
    if (haut >= position && bas <= position + hauteurEcran) return;
    this.defileur.scrollTop = Math.max(0, (haut + bas - hauteurEcran) / 2);
  }

  detruire(): void {
    this.defileur.removeEventListener("scroll", this.ecoute);
    this.cale.remove();
  }
}
