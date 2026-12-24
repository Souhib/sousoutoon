/** Lire un fichier WebVTT : ce qu'il faut pour écrire des répliques, et rien de plus. */

export interface Morceau {
  texte: string;
  italique: boolean;
}

export interface Replique {
  debut: number;
  fin: number;
  /** Un écriteau ou une chanson, à écrire en haut pour ne pas couvrir le dialogue. */
  haut: boolean;
  lignes: Morceau[][];
}

const TEMPS = /(?:(\d+):)?(\d{2}):(\d{2})[.,](\d{3})/;
const FLECHE = new RegExp(`${TEMPS.source}\\s*-->\\s*${TEMPS.source}(.*)`);

const secondes = (m: RegExpExecArray, i: number): number =>
  Number(m[i] ?? 0) * 3600 + Number(m[i + 1]) * 60 + Number(m[i + 2]) + Number(m[i + 3]) / 1000;

const ENTITES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&nbsp;": "\u00a0",
  "&lrm;": "",
  "&rlm;": "",
};

/** Garde l'italique, jette le reste : couleurs, polices, et les ordres ASS que ffmpeg laisse passer. */
function decouper(ligne: string, italique: { oui: boolean }): Morceau[] {
  const morceaux: Morceau[] = [];
  for (const bout of ligne.replace(/\{\\[^}]*\}/g, "").split(/(<[^>]*>)/)) {
    if (/^<i[.>]/i.test(bout) || bout === "<i>") italique.oui = true;
    else if (/^<\/i>/i.test(bout)) italique.oui = false;
    else if (bout && !/^<[^>]*>$/.test(bout)) {
      const texte = bout.replace(/&\w+;/g, (e) => ENTITES[e] ?? e);
      morceaux.push({ texte, italique: italique.oui });
    }
  }
  return morceaux;
}

export function lireVtt(texte: string): Replique[] {
  const repliques: Replique[] = [];
  for (const bloc of texte.replace(/\r\n?/g, "\n").split(/\n{2,}/)) {
    const lignes = bloc.split("\n").filter((l) => l.trim() !== "");
    const i = lignes.findIndex((l) => l.includes("-->"));
    const m = i < 0 ? null : FLECHE.exec(lignes[i] ?? "");
    if (!m) continue;
    const [debut, fin] = [secondes(m, 1), secondes(m, 5)];
    const brut = lignes.slice(i + 1);
    const enTete = /\{\\an[789]\}/.test(brut[0] ?? "");
    const italique = { oui: false };
    const ecrites = brut.map((l) => decouper(l, italique)).filter((l) => l.length > 0);
    if (fin <= debut || ecrites.length === 0) continue;
    const place = /\bline:(\d+)(%?)/.exec(m[9] ?? "");
    const haut = enTete || (place !== null && Number(place[1]) < (place[2] ? 40 : 6));
    repliques.push({ debut, fin, haut, lignes: ecrites });
  }
  return repliques.sort((a, b) => a.debut - b.debut);
}

/** Les répliques à l'écran à cet instant, dans l'ordre. */
export function aLInstant(repliques: readonly Replique[], t: number): Replique[] {
  // Recherche par moitiés : un film a deux mille répliques, et on demande dix fois par seconde.
  let [a, b] = [0, repliques.length];
  while (a < b) {
    const m = (a + b) >> 1;
    if ((repliques[m]?.debut ?? 0) <= t) a = m + 1;
    else b = m;
  }
  const la: Replique[] = [];
  for (let i = a - 1; i >= 0 && i > a - 12; i--) {
    const r = repliques[i];
    if (r && r.fin > t) la.unshift(r);
  }
  return la;
}
