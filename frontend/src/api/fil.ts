import { soignerAntenne, soignerChaine } from "./client";
import { type Antenne, type Chaine, type ChaineId, type Fixe } from "./types";

export interface Ecoute {
  antenne(a: Antenne): void;
  chaine(c: Chaine): void;
  fixe(chaine: ChaineId, fixe: Fixe): void;
  spectateurs(chaine: ChaineId, nombre: number): void;
  /** `false` seulement quand la coupure dure : un clignement ne mérite pas un mot à l'écran. */
  connexion(ok: boolean): void;
}

export interface Fil {
  relancer: () => void;
  arreter: () => void;
}

interface Messages {
  antenne: Antenne;
  chaine: Chaine;
  fixe: { chaine: ChaineId; fixe: Fixe };
  spectateurs: { chaine: ChaineId; spectateurs: number };
}

const ATTENTES_MS = [500, 1000, 2000, 4000, 8000, 15_000];
/** Il vient une image fixe toutes les 2 s, 12 s quand le serveur se ménage : un long silence veut dire un fil mort. */
const SILENCE_MS = 45_000;
const PATIENCE_MS = 3000;

/** Le fil d'événements, qui revient toujours : `EventSource` abandonne sur une erreur HTTP. */
export function suivre(ecoute: Ecoute): Fil {
  let source: EventSource | null = null;
  let essais = 0;
  let dernier = Date.now();
  let retour: ReturnType<typeof setTimeout> | undefined;
  let plainte: ReturnType<typeof setTimeout> | undefined;

  const entendu = () => {
    dernier = Date.now();
    essais = 0;
    clearTimeout(plainte);
    plainte = undefined;
    ecoute.connexion(true);
  };
  const sur = <T extends keyof Messages>(type: T, faire: (donnees: Messages[T]) => void) => {
    source?.addEventListener(type, (e: MessageEvent<string>) => {
      entendu();
      faire(JSON.parse(e.data) as Messages[T]);
    });
  };

  const ouvrir = () => {
    clearTimeout(retour);
    source?.close();
    source = new EventSource("/api/evenements");
    dernier = Date.now();
    sur("antenne", (a) => {
      ecoute.antenne(soignerAntenne(a));
    });
    sur("chaine", (c) => {
      ecoute.chaine(soignerChaine(c));
    });
    sur("fixe", (d) => {
      ecoute.fixe(d.chaine, d.fixe);
    });
    sur("spectateurs", (d) => {
      ecoute.spectateurs(d.chaine, d.spectateurs);
    });
    source.onerror = () => {
      source?.close();
      plainte ??= setTimeout(() => {
        ecoute.connexion(false);
      }, PATIENCE_MS);
      retour = setTimeout(ouvrir, ATTENTES_MS[Math.min(essais++, ATTENTES_MS.length - 1)]);
    };
  };

  const garde = setInterval(() => {
    if (Date.now() - dernier > SILENCE_MS) ouvrir();
  }, 5000);
  ouvrir();

  return {
    relancer: () => {
      essais = 0;
      ouvrir();
    },
    arreter: () => {
      clearInterval(garde);
      clearTimeout(retour);
      clearTimeout(plainte);
      source?.close();
    },
  };
}
