import { soigner } from "../temps/mots";
import {
  type Antenne,
  type Chaine,
  type ChaineId,
  type CodeErreur,
  type DemandeSeance,
  type Moi,
  type Passage,
  type Reglages,
  type Seance,
} from "./types";

/** `reseau` n'est pas un code du serveur : c'est son silence. */
export type CodeEchec = CodeErreur | "reseau";

export class ErreurApi extends Error {
  readonly code: CodeEchec;
  readonly status: number;
  /** Ce que le serveur demande d'attendre avant de revenir (`Retry-After`). */
  readonly attendre_ms: number | null;

  constructor(code: CodeEchec, status: number, attendre_ms: number | null = null) {
    super(code);
    this.code = code;
    this.status = status;
    this.attendre_ms = attendre_ms;
  }
}

const CODES: Record<number, CodeErreur> = {
  400: "invalide",
  403: "interdit",
  404: "inconnu",
  409: "pas_encore",
};

async function erreur(r: Response): Promise<ErreurApi> {
  const corps: unknown = await r.json().catch(() => null);
  const dit =
    corps && typeof corps === "object" && "code" in corps && typeof corps.code === "string"
      ? (corps.code as CodeErreur)
      : null;
  const attente = Number(r.headers.get("Retry-After"));
  // Un 502 ou 503 sans code vient du proxy, un 503 « interne » du serveur qui démarre : rien n'est en
  // panne, il suffit de revenir.
  const absent = r.status >= 502 && (dit === null || (dit === "interne" && r.status === 503));
  const code = absent ? "reseau" : (dit ?? CODES[r.status] ?? "interne");
  return new ErreurApi(code, r.status, attente > 0 ? attente * 1000 : null);
}

interface Options {
  methode?: "GET" | "POST" | "PUT";
  corps?: unknown;
  delai_ms?: number;
}

async function demander(chemin: string, o: Options = {}): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(chemin, {
      method: o.methode ?? "GET",
      signal: AbortSignal.timeout(o.delai_ms ?? 10_000),
      ...(o.corps === undefined
        ? {}
        : { body: JSON.stringify(o.corps), headers: { "Content-Type": "application/json" } }),
    });
  } catch {
    throw new ErreurApi("reseau", 0);
  }
  if (!r.ok) throw await erreur(r);
  return r;
}

const lire = async <T>(chemin: string, o?: Options): Promise<T> => {
  const r = await demander(chemin, o);
  try {
    return (await r.json()) as T;
  } catch {
    throw new ErreurApi("reseau", r.status);
  }
};

const ouNul = (s: string | null) => (s === null ? null : soigner(s));

export const soignerPassage = (p: Passage): Passage => ({
  ...p,
  titre: soigner(p.titre),
  titre_original: ouNul(p.titre_original),
  sous_titre: ouNul(p.sous_titre),
  resume: ouNul(p.resume),
});
export const soignerChaine = (c: Chaine): Chaine => ({
  ...c,
  passages: c.passages.map(soignerPassage),
});
export const soignerAntenne = (a: Antenne): Antenne => ({
  ...a,
  chaines: a.chaines.map(soignerChaine),
});

export const api = {
  moi: () => lire<Moi>("/api/moi"),

  reglages: (reglages: Reglages) =>
    lire<Reglages>("/api/moi/reglages", { methode: "PUT", corps: reglages }),

  async programmes(chaine: ChaineId, depuis: number, nombre: number): Promise<Passage[]> {
    const r = await lire<{ passages: Passage[] }>(
      `/api/chaines/${chaine}/programmes?depuis=${depuis}&nombre=${nombre}`,
    );
    return r.passages.map(soignerPassage);
  },

  /**
   * Long : le serveur ne répond qu'une fois le premier morceau de vidéo prêt, et il essaie parfois deux façons de
   * le préparer. Renoncer avant lui ferait passer un fichier illisible pour une connexion perdue, et laisserait
   * derrière nous une séance que personne ne regarde.
   */
  async ouvrir(demande: DemandeSeance): Promise<Seance> {
    const s = await lire<Seance>("/api/seances", {
      methode: "POST",
      corps: demande,
      delai_ms: 40_000,
    });
    return { ...s, passage: soignerPassage(s.passage) };
  },

  async vie(jeton: string, position_ms: number, en_pause: boolean): Promise<void> {
    await demander(`/api/seances/${jeton}/vie`, {
      methode: "POST",
      corps: { position_ms: Math.max(0, Math.round(position_ms)), en_pause },
    });
  },

  /** `sendBeacon` part même si la page se ferme, et ne coûte aucune attente. */
  fin(jeton: string): void {
    const chemin = `/api/seances/${jeton}/fin`;
    if (!navigator.sendBeacon(chemin))
      void fetch(chemin, { method: "POST", keepalive: true }).catch(() => undefined);
  },

  texte: async (chemin: string): Promise<string> => (await demander(chemin)).text(),
};

export type Api = typeof api;
