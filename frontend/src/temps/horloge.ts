/**
 * L'heure du serveur. L'écart est repris à chaque nouvelle ; `Date.now()` et non `performance.now()`,
 * qui s'arrête sur certains navigateurs quand la machine dort.
 */
export class Horloge {
  #ecart = 0;
  #calee = false;

  /** `aller_ms` : durée de l'aller-retour, si on la connaît ; la réponse date d'une moitié. */
  caler(maintenant_ms: number, aller_ms = 0): void {
    const ecart = maintenant_ms + aller_ms / 2 - Date.now();
    // Une nouvelle retardée par le réseau ne doit pas faire trembler l'heure.
    if (!this.#calee || Math.abs(ecart - this.#ecart) > 400) this.#ecart = ecart;
    this.#calee = true;
  }

  get calee(): boolean {
    return this.#calee;
  }

  maintenant = (): number => Date.now() + this.#ecart;
}

export const horloge = new Horloge();
