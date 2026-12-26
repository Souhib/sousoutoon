/** Le temps et les programmes, dits en français. Une seule source pour toutes les phrases. */
import { categorieDe, numeroDe } from "../api/chaines";
import { type CategorieId, type ChaineId, type Passage } from "../api/types";
import { type Situation } from "./grille";

/** Espace insécable : une heure ou un nombre ne se coupe jamais en fin de ligne. */
const I = "\u00a0";
const MIN = 60_000;
const deux = (n: number) => String(n).padStart(2, "0");

export function heure(ms: number): string {
  const d = new Date(ms);
  return `${d.getHours()}${I}h${I}${deux(d.getMinutes())}`;
}

export function dureeDite(ms: number): string {
  const m = Math.max(0, Math.round(ms / MIN));
  if (m < 1) return "moins d’une minute";
  return m < 60 ? `${m}${I}min` : `${Math.floor(m / 60)}${I}h${I}${deux(m % 60)}`;
}

export function chrono(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const [h, m] = [Math.floor(s / 3600), Math.floor(s / 60) % 60];
  const minutes = h ? `${h}${I}h${I}${deux(m)}` : `${m}`;
  return `${minutes}${I}min${I}${deux(s % 60)}${I}s`;
}

/** Apostrophes, points de suspension et espaces insécables : Jellyfin ne les met pas. */
export function soigner(s: string): string {
  return s
    .replace(/'/g, "’")
    .replace(/\s*\.\.\./g, "…")
    .replace(/[ \u00a0]*([:;?!»])(?=[\s…]|$)/g, `${I}$1`)
    .replace(/ [-–—] /g, `${I}- `)
    .replace(/«\s*/g, `«${I}`)
    .trim();
}

/** « Grand Prix Escargot : la finale » devient « Grand Prix Escargot » là où la place manque. */
export function titreCourt(titre: string, max: number): string {
  if (titre.length <= max) return titre;
  const [debut = ""] = titre.split(/\s[:-]/);
  return debut.length >= 4 ? debut : titre;
}

/** « Séries 2 » : le nom, là où celui de la catégorie ne suffit pas à dire laquelle de ses deux chaînes. */
export const nomNumerote = (nom: string, id: ChaineId): string => `${nom}${I}${numeroDe(id)}`;

const GENRE: Record<CategorieId, string> = {
  series: "Série",
  animes: "Animé",
  "dessins-animes": "Dessin animé",
  films: "Film",
  spectacles: "Spectacle",
};

/**
 * « Saison 2, épisode 25 », ou « Hors-série » : Jellyfin range ce qui est hors saison dans une saison 0, un mot de
 * rangement que personne n'emploie devant sa télé. Son numéro dans ce rangement ne dirait rien non plus.
 */
function rangEpisode(p: Passage): string | null {
  if (p.saison === 0) return "Hors-série";
  if (p.saison === null || p.episode === null) return null;
  return `Saison${I}${p.saison}, épisode${I}${p.episode}`;
}

/** « Saison 2, épisode 25 : Le Paillasson du voisin », « Hors-série : La Baleine des nuages » ou « Film de 1922 ». */
export function quoi(p: Passage): string {
  const rang = rangEpisode(p);
  return rang && p.sous_titre ? `${rang}${I}: ${p.sous_titre}` : quoiCourt(p);
}

/** La même chose en plus court, pour un drap ou un petit écran. */
export function quoiCourt(p: Passage): string {
  const genre = GENRE[categorieDe(p.chaine)];
  return rangEpisode(p) ?? (p.annee ? `${genre} de${I}${p.annee}` : genre);
}

/** « Science-fiction, action, comédie » */
export const genresDits = (genres: readonly string[]): string =>
  genres.map((g, i) => (i === 0 ? g : g.toLowerCase())).join(", ");

/**
 * « encore 48 min ». Sous la minute, « encore moins d’une minute » se lirait « encore moins ». `court` : pour une
 * toile étroite.
 */
export function reste(p: Passage, t: number, court = false): string {
  const ms = p.fin_ms - t;
  if (ms >= MIN / 2) return `encore ${dureeDite(ms)}`;
  return court ? dureeDite(ms) : `${dureeDite(ms)} avant la fin`;
}

export function ligneEtat(p: Passage, s: Situation, t: number): string {
  if (s.enDirect) return `En direct, ${reste(p, t)}`;
  return `Vous êtes ${dureeDite(s.retard_ms)} derrière le direct`;
}

/** « depuis 12 min » */
export const depuis = (p: Passage, t: number): string =>
  t - p.debut_ms < MIN ? "à l’instant" : `depuis ${dureeDite(t - p.debut_ms)}`;

/** « vous en étiez à 12 min », et de quoi si ce n'est plus le programme à l'antenne. */
export function reprise(
  r: { seq: number; titre: string; position_ms: number },
  courant: Passage | null,
): string {
  const ou =
    r.position_ms < MIN ? "vous étiez au début" : `vous en étiez à ${dureeDite(r.position_ms)}`;
  return courant && courant.seq !== r.seq ? `${ou} de ${r.titre}` : ou;
}

export function voisins(n: number): string | null {
  if (n < 1) return null;
  return n === 1 ? `1${I}voisin` : `${n}${I}voisins`;
}

/** « Il y a trop de monde… » : le temps qui reste avant un nouvel essai. */
export const dansSecondes = (ms: number): string => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return s <= 1 ? "dans un instant" : `dans ${s}${I}s`;
};

const LANGUES: Record<string, string> = {
  fr: "Français",
  en: "Anglais",
  ja: "Japonais",
  es: "Espagnol",
  de: "Allemand",
  it: "Italien",
  ar: "Arabe",
  pt: "Portugais",
  ko: "Coréen",
  zh: "Chinois",
  ru: "Russe",
};

/** Le nom d'une piste : la langue d'abord, puis ce qui la distingue d'une autre de même langue. */
export function nomPiste(p: { langue: string | null; nom: string }): string {
  const langue = p.langue ? (LANGUES[p.langue] ?? p.langue) : null;
  if (!langue) return p.nom || "Langue inconnue";
  const propre = soigner(p.nom);
  if (!propre || propre.toLowerCase().startsWith(langue.toLowerCase())) return propre || langue;
  return `${langue} (${propre})`;
}
