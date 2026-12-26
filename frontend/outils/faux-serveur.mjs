#!/usr/bin/env node
/**
 * Le faux serveur : tout `docs/api.md` avec Node seul, pour écrire et éprouver le site sans rien d'autre.
 *
 *   npm run faux                       l'API sur http://127.0.0.1:8410 (vite s'y relie tout seul)
 *   npm run faux -- --site dist        sert aussi la page construite, avec la CSP de deploy/
 *   BIPS=1 npm run faux                rend les bips audibles (muets d'office)
 *   COMPTEUR=0 npm run faux            sans la position incrustée, pour une belle capture
 *
 * La grille est déterministe (vraies durées), la vidéo est fabriquée au vol par ffmpeg à partir de
 * `exemples/`, avec la position incrustée en haut à gauche et une piste son, muette sauf avec BIPS=1. Les
 * programmes sont inventés ou du domaine public, leurs images peintes par `illustrations/peindre.py`.
 *
 * Commandes d'essai, toutes en GET :
 *   /faux/etat                         séances ouvertes, requêtes reçues, heure simulée
 *   /faux/avancer?s=600                avance l'horloge du serveur
 *   /faux/avant-fin?chaine=films&s=20  se place 20 s avant la fin du programme en cours
 *   /faux/programmer?chaine=films&n=3&s=1500   met le programme n (à partir de 0) à l'antenne depuis 1500 s ;
 *                                      l'autre chaîne de la catégorie suit, un demi-tour plus loin
 *   /faux/vitesse?x=60                 accélère la grille (la vidéo, elle, reste à vitesse réelle)
 *   /faux/refus?code=complet&fois=2    complet, illisible, inconnu, interdit, interne ; fois=0 annule
 *   /faux/abime?chaine=films           le programme en cours de cette chaîne ne s'ouvre plus
 *   /faux/court?chaine=films&s=28      l'image du programme en cours finit 28 s avant l'heure annoncée
 *   /faux/perdre                       oublie toutes les séances
 *   /faux/couper?s=8&quoi=sse          coupe « sse » ou « tout » pendant 8 s
 *   /faux/lenteur?ms=2500              délai ajouté à l'ouverture d'une séance
 *   /faux/voisins?chaine=films&n=3
 *   /faux/remise                       tout remet à zéro
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ICI = dirname(fileURLToPath(import.meta.url));
const EXEMPLES = join(ICI, "exemples");
const PORT = Number(process.env["PORT"] ?? 8410);
/** Un bip par seconde pour juger le calage du son à l'oreille ; muet d'office, pour ne déranger personne. */
const FORCE_BIP = process.env["BIPS"] === "1" ? 0.12 : 0;
/** La position dans l'image, pour juger d'un saut à l'œil. */
const COMPTEUR = process.env["COMPTEUR"] !== "0";
const iSite = process.argv.indexOf("--site");
const SITE = iSite > 0 ? process.argv[iSite + 1] : null;

const SEGMENT_S = 4;
const SEMAINE_MS = 7 * 86400e3;
/** Le programme suivant s'ouvre un peu avant l'heure, pour enchaîner sans attente. */
const PREPARATION_MS = 30e3;

const CATEGORIES = JSON.parse(readFileSync(join(EXEMPLES, "programmes.json"), "utf8"));
/** À cette heure de référence, chaque catégorie est à un endroit différent de son cycle. */
const REFERENCE = Date.UTC(2026, 0, 1, 20, 0, 0);
const DEPARTS = { series: 34, animes: 9, "dessins-animes": 17, films: 158, spectacles: 71 };
for (const c of CATEGORIES) {
  c.cycle_ms = c.programmes.reduce((s, p) => s + p.duree_s * 1000, 0);
  c.zero = REFERENCE - DEPARTS[c.id] * 60e3;
}
/** Les deux chaînes d'une catégorie jouent le même cycle à un demi-tour l'une de l'autre : jamais le même titre à la fois. */
const CHAINES = CATEGORIES.flatMap((categorie) =>
  [1, 2].map((numero) => ({
    id: numero === 1 ? categorie.id : `${categorie.id}-2`,
    categorie,
    numero,
    programmes: categorie.programmes,
    avance_ms: (numero - 1) * Math.round(categorie.cycle_ms / 2),
  })),
);
/** Le début du tour zéro de cette chaîne. */
const zero = (chaine) => chaine.categorie.zero - chaine.avance_ms;

/* ---------------------------------------------------------------- l'état */

const neuf = () => ({
  decalage: 0,
  vitesse: 1,
  ancre: Date.now(),
  refus: null,
  abimes: new Set(),
  courts: new Map(),
  lenteur: 0,
  coupure: { quoi: "sse", jusqua: 0 },
  voisins: { series: 2, "animes-2": 2, "dessins-animes": 1, films: 3, "films-2": 1 },
  requetes: {},
});
let etat = neuf();
let reglages = { langue: "vf", sous_titres: "auto", voyage: true };
let version = 1;
let evenement = 0;
const seances = new Map();
const abonnes = new Set();

const maintenant = () => {
  const n = Date.now();
  return Math.round(n + etat.decalage + (n - etat.ancre) * (etat.vitesse - 1));
};

/* ---------------------------------------------------------------- la grille */

function passage(chaine, seq) {
  const n = chaine.programmes.length;
  const tour = Math.floor(seq / n);
  const i = seq - tour * n;
  const p = chaine.programmes[i];
  let debut = zero(chaine) + tour * chaine.categorie.cycle_ms;
  for (let k = 0; k < i; k++) debut += chaine.programmes[k].duree_s * 1000;
  return {
    seq,
    chaine: chaine.id,
    debut_ms: debut,
    fin_ms: debut + p.duree_s * 1000,
    titre: p.titre,
    titre_original: p.titre_original,
    sous_titre: p.sous_titre,
    saison: p.saison,
    episode: p.episode,
    annee: p.annee,
    genres: p.genres,
    resume: p.resume,
    resume_langue: p.resume_langue,
    images: {
      fond: p.fond && `/images/${p.fond}`,
      affiche: p.affiche && `/images/${p.affiche}`,
      logo: null,
    },
  };
}

function seqEnCours(chaine, t) {
  const n = chaine.programmes.length;
  let seq = Math.floor((t - zero(chaine)) / chaine.categorie.cycle_ms) * n;
  while (passage(chaine, seq).fin_ms <= t) seq++;
  return seq;
}

/** Une prise toutes les deux secondes, chaque chaîne à son tour : vingt secondes pour les dix. */
const PAS_FIXE_MS = 2e3;
const TOUR_FIXES_MS = CHAINES.length * PAS_FIXE_MS;
function fixe(chaine, t) {
  const seq = seqEnCours(chaine, t);
  const p = chaine.programmes[seq % chaine.programmes.length];
  const retard = CHAINES.indexOf(chaine) * PAS_FIXE_MS;
  const k = Math.floor((t - retard) / TOUR_FIXES_MS);
  const [fichier, couleur] = p.plans[k % p.plans.length];
  const prise_ms = k * TOUR_FIXES_MS + retard;
  return { url: `/fixes/${chaine.id}/${k}/${fichier}`, prise_ms, couleur };
}

function voirChaine(chaine, t) {
  const seq = seqEnCours(chaine, t);
  return {
    id: chaine.id,
    categorie: chaine.categorie.id,
    numero: chaine.numero,
    nom: chaine.categorie.nom,
    passages: Array.from({ length: 12 }, (_, i) => passage(chaine, seq + i)),
    spectateurs: etat.voisins[chaine.id] ?? 0,
    fixe: fixe(chaine, t),
  };
}
const voirAntenne = (t = maintenant()) => ({
  maintenant_ms: t,
  version,
  chaines: CHAINES.map((c) => voirChaine(c, t)),
});

/* ---------------------------------------------------------------- le fil d'événements */

function envoyer(event, donnees, a = abonnes) {
  evenement++;
  for (const r of a)
    r.write(`id: ${evenement}\nevent: ${event}\ndata: ${JSON.stringify(donnees)}\n\n`);
}
const rediffuser = () => {
  version++;
  envoyer("antenne", voirAntenne());
};

let vus = {};
setInterval(() => {
  const t = maintenant();
  for (const c of CHAINES) {
    const seq = seqEnCours(c, t);
    if (vus[c.id] !== undefined && vus[c.id] !== seq) {
      version++;
      envoyer("chaine", voirChaine(c, t));
    }
    vus[c.id] = seq;
  }
}, 250);
const prises = {};
setInterval(() => {
  const t = maintenant();
  for (const c of CHAINES) {
    const f = fixe(c, t);
    if (prises[c.id] !== f.url) envoyer("fixe", { chaine: c.id, fixe: f });
    prises[c.id] = f.url;
  }
}, 250);
setInterval(() => {
  for (const [j, s] of seances) if (Date.now() - s.vue > 60e3) seances.delete(j);
}, 5e3);

/* ---------------------------------------------------------------- les séances */

class Refus extends Error {
  constructor(status, code, detail, entetes = {}) {
    super(detail);
    Object.assign(this, { status, code, entetes });
  }
}
const REFUS = {
  complet: () => new Refus(503, "complet", "Trop de conversions.", { "Retry-After": "4" }),
  illisible: () => new Refus(502, "illisible", "Fichier en panne."),
  inconnu: () => new Refus(404, "inconnu", "Programme inconnu."),
  interne: () => new Refus(500, "interne", "Panne d'essai."),
  interdit: () => new Refus(403, "interdit", "Appareil inconnu."),
};

function pistes(chaine) {
  const { id } = chaine.categorie;
  const vo = id === "animes" ? ["ja", "Japonais"] : ["en", "Anglais"];
  const seule = id === "dessins-animes" || id === "spectacles";
  const audios = [{ index: 1, langue: "fr", nom: "Français" }];
  if (!seule) audios.push({ index: 2, langue: vo[0], nom: vo[1] });
  const st = (index, langue, nom, genre, force) => ({ index, langue, nom, genre, force });
  const sousTitres = seule
    ? []
    : [
        st(3, "fr", "Français, passages en langue étrangère", "texte", true),
        st(4, "fr", "Français", "texte", false),
        st(5, "en", "Anglais", "texte", false),
      ];
  if (id === "films") sousTitres.push(st(6, "fr", "Français (image)", "image", false));
  return { audios, sousTitres };
}

const entier = (x) => x === null || (Number.isInteger(x) && x >= 0);

async function ouvrir(d) {
  const chaine = CHAINES.find((c) => c.id === d?.chaine);
  if (!chaine) throw new Refus(404, "inconnu", "Chaîne inconnue.");
  if (![d.seq, d.position_ms, d.audio, d.incruste].every(entier) || !Array.isArray(d.codecs))
    throw new Refus(400, "invalide", "Demande mal formée.");
  if (!["auto", "1080", "720", "480"].includes(d.qualite))
    throw new Refus(400, "invalide", "Qualité inconnue.");
  const t = maintenant();
  const courant = seqEnCours(chaine, t);
  const seq = d.seq ?? courant;
  const p = passage(chaine, seq);
  if (seq > courant && p.debut_ms - t > PREPARATION_MS)
    throw new Refus(409, "pas_encore", "Ce programme n'a pas commencé.");
  if (t - p.fin_ms > SEMAINE_MS) throw new Refus(404, "inconnu", "Programme trop ancien.");
  if (d.position_ms === null && seq !== courant)
    throw new Refus(400, "invalide", "Le direct n'est pas sur ce programme.");

  if (etat.refus && etat.refus.reste > 0) {
    etat.refus.reste--;
    throw REFUS[etat.refus.code]();
  }
  if (etat.abimes.has(`${chaine.id}/${seq}`)) throw REFUS.illisible();
  await new Promise((r) => setTimeout(r, 180 + etat.lenteur));

  const duree = p.fin_ms - p.debut_ms - (etat.courts.get(`${chaine.id}/${seq}`) ?? 0);
  const position = Math.min(d.position_ms ?? maintenant() - p.debut_ms, duree - 1000);
  const { audios, sousTitres } = pistes(chaine);
  const fr = audios.find((a) => a.langue === "fr");
  const autre = audios.find((a) => a.langue !== "fr");
  const voulu = audios.find((a) => a.index === d.audio);
  const audio = voulu ?? (reglages.langue === "vo" ? (autre ?? fr) : fr);
  const complet = sousTitres.find((s) => s.langue === "fr" && !s.force && s.genre === "texte");
  const force = sousTitres.find((s) => s.langue === "fr" && s.force);
  const parDefaut =
    reglages.sous_titres === "jamais"
      ? null
      : reglages.sous_titres === "toujours" || audio.langue !== "fr"
        ? complet
        : force;
  const jeton = randomBytes(18).toString("base64url");
  seances.set(jeton, {
    chaine,
    seq,
    duree_s: duree / 1000,
    position,
    audio: audio.index,
    incruste: d.incruste,
    codecs: d.codecs,
    ouverte: Date.now(),
    vue: Date.now(),
  });
  return {
    jeton,
    liste: `/api/flux/${jeton}/liste.m3u8`,
    mode: d.qualite === "auto" && d.incruste === null ? "copie" : "repli",
    passage: p,
    position_ms: position,
    duree_ms: duree,
    audio: audio.index,
    audios,
    sous_titres: sousTitres.map((s) => ({
      ...s,
      // Le sous-titre anglais n'est jamais prêt : le site doit savoir le dire.
      url: s.genre === "texte" && s.index !== 5 ? `/flux/${jeton}/st-${s.index}.vtt` : null,
    })),
    sous_titre_defaut: d.incruste === null ? (parDefaut?.index ?? null) : null,
    incruste: d.incruste,
  };
}

function seance(jeton) {
  const s = seances.get(jeton);
  if (!s) throw new Refus(404, "inconnu", "Séance perdue.");
  return s;
}

function liste(jeton) {
  const s = seance(jeton);
  const n = Math.ceil(s.duree_s / SEGMENT_S);
  const lignes = [
    "#EXTM3U",
    "#EXT-X-VERSION:6",
    "#EXT-X-PLAYLIST-TYPE:VOD",
    "#EXT-X-INDEPENDENT-SEGMENTS",
    `#EXT-X-TARGETDURATION:${SEGMENT_S}`,
    "#EXT-X-MEDIA-SEQUENCE:0",
    `#EXT-X-START:TIME-OFFSET=${(s.position / 1000).toFixed(3)},PRECISE=YES`,
  ];
  for (let i = 0; i < n; i++)
    lignes.push(
      `#EXTINF:${Math.min(SEGMENT_S, s.duree_s - i * SEGMENT_S).toFixed(3)},`,
      `/flux/${jeton}/${i}.ts`,
    );
  return lignes.concat("#EXT-X-ENDLIST", "").join("\n");
}

/* ---------------------------------------------------------------- la vidéo */

const enCache = new Map();

/** Un segment autonome : une image qui glisse lentement, la position incrustée, un bip par seconde. */
function fabriquer(chaine, seq, n, audio, duree_s) {
  const cle = `${chaine.id}/${seq}/${n}/${audio}`;
  let s = enCache.get(cle);
  if (s) return s;
  const p = chaine.programmes[seq % chaine.programmes.length];
  const t0 = n * SEGMENT_S;
  const d = Math.min(SEGMENT_S, duree_s - t0);
  const [image] = p.plans[Math.floor(n / 2) % p.plans.length];
  const [l, h] = [44, 64];
  // Un chiffre = une découpe de la bande « 0123456789: » dont l'abscisse suit le temps.
  const u = `floor(${t0}+t+0.001)`;
  const rangs = [`${u}/3600`, `-1`, `mod(${u}/600,6)`, `mod(${u}/60,10)`, `-1`];
  rangs.push(`mod(${u}/10,6)`, `mod(${u},10)`);
  const x = (r) => (r === "-1" ? 10 * l : `${l}*floor(${r})`);
  const decoupes = rangs.map((r, i) => `[c${i}]crop=${l}:${h}:x='${x(r)}':y=0[d${i}]`);
  const noms = rangs.map((_, i) => i);
  const sens = Math.floor(n / 2) % 2 ? "1-" : "";
  // Comme de vrais fichiers : un film large, une vieille série en 4:3 ; à la page de poser les bandes.
  const pair = (v) => 2 * Math.round(v / 2);
  const r = p.rapport ?? 16 / 9;
  const [vl, vh] = r > 1.78 ? [1280, pair(1280 / r)] : [pair(720 * r), 720];
  const graphe = [
    `[0:v]scale=${pair(vl * 1.1)}:${pair(vh * 1.1)}:force_original_aspect_ratio=increase,crop=${vl}:${vh}:x='(in_w-${vl})*(${sens}(${n % 2}+t/${SEGMENT_S})/2)':y='(in_h-${vh})/2',setsar=1[f]`,
    `[1:v]split=7${noms.map((i) => `[c${i}]`).join("")}`,
    ...decoupes,
    `${noms.map((i) => `[d${i}]`).join("")}hstack=7[h]`,
    `[f][h]overlay=40:${COMPTEUR ? 40 : -h},format=yuv420p[v]`,
  ].join(";");
  const ton = 262 + CHAINES.indexOf(chaine) * 65 + (audio === 2 ? 400 : 0);
  const son = `aevalsrc='${FORCE_BIP}*sin(2*PI*${ton}*t)*between(mod(t,1),0.02,0.14)':s=48000:d=${d}`;
  const fixes = ["-loop", "1", "-framerate", "25", "-t", String(d), "-i"];
  const args = ["-v", "error", "-nostdin"];
  args.push(...fixes, join(EXEMPLES, image), ...fixes, join(EXEMPLES, "chiffres.png"));
  args.push("-f", "lavfi", "-i", son, "-filter_complex", graphe, "-map", "[v]", "-map", "2:a");
  args.push("-c:v", "libx264", "-preset", "ultrafast", "-crf", "27", "-g", "50", "-bf", "0");
  args.push("-c:a", "aac", "-b:a", "96k", "-ac", "2", "-t", String(d));
  args.push("-output_ts_offset", String(t0), "-muxdelay", "0", "-muxpreload", "0");
  args.push("-f", "mpegts", "pipe:1");
  s = new Promise((ok, ko) => {
    const f = spawn("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
    const morceaux = [];
    let plainte = "";
    f.stdout.on("data", (b) => morceaux.push(b));
    f.stderr.on("data", (b) => (plainte += b));
    f.on("error", ko);
    f.on("close", (code) => (code ? ko(new Error(plainte)) : ok(Buffer.concat(morceaux))));
  });
  s.catch(() => enCache.delete(cle));
  enCache.set(cle, s);
  if (enCache.size > 90) enCache.delete(enCache.keys().next().value);
  return s;
}

const heure = (s) => {
  const [h, m] = [Math.floor(s / 3600), Math.floor(s / 60) % 60];
  return `${h ? `${h} h ` : ""}${m} min ${String(s % 60).padStart(2, "0")} s`;
};
const marque = (s) =>
  `${[s / 3600, (s / 60) % 60, s % 60].map((x) => String(Math.floor(x)).padStart(2, "0")).join(":")}.000`;

function sousTitres(s, index) {
  let vtt = "WEBVTT\n\n";
  for (let t = 1; t < s.duree_s; t += 5) {
    const k = Math.floor(t / 5) % 6;
    // La piste forcée ne parle que de temps en temps.
    if (index === 3 && k !== 2) continue;
    const texte =
      k === 2
        ? "- Où en est-on ?\n- À <i>" + heure(t) + "</i>, exactement."
        : k === 4
          ? "{\\an8}Écriteau en haut : " + heure(t)
          : `Il s’est écoulé ${heure(t)}.`;
    vtt += `${marque(t)} --> ${marque(t + 4)}\n${texte}\n\n`;
  }
  return vtt;
}

/* ---------------------------------------------------------------- HTTP */

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
};

/** Les en-têtes de la vraie mise en ligne : une page qui les enfreint casse ici, pas en production. */
const ENTETES_SITE = SITE
  ? Object.fromEntries(
      [
        ...readFileSync(join(ICI, "../../deploy/caddy-corps.template"), "utf8").matchAll(
          /^\t(X-[\w-]+|Referrer-Policy|Cross-[\w-]+|Permissions-Policy|Content-Security-Policy) "?(.+?)"?$/gm,
        ),
      ].map((m) => [m[1], m[2]]),
    )
  : {};

const json = (r, status, corps, entetes = {}) => {
  r.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    ...entetes,
  });
  r.end(corps === undefined ? "" : JSON.stringify(corps));
};
const vide = (r) => r.writeHead(204).end();

async function corps(q) {
  let t = "";
  for await (const b of q) {
    t += b;
    if (t.length > 4096) throw new Refus(400, "invalide", "Corps trop long.");
  }
  try {
    return t ? JSON.parse(t) : null;
  } catch {
    throw new Refus(400, "invalide", "Corps illisible.");
  }
}

async function fichier(r, racine, chemin, entetes) {
  const f = join(racine, normalize("/" + chemin));
  try {
    const b = await readFile(f);
    r.writeHead(200, {
      "Content-Type": TYPES[extname(f)] ?? "application/octet-stream",
      ...entetes,
    }).end(b);
  } catch {
    if (racine === EXEMPLES || extname(chemin)) return r.writeHead(404).end();
    const b = await readFile(join(racine, "index.html"));
    r.writeHead(200, { "Content-Type": TYPES[".html"], ...entetes }).end(b);
  }
}

function commande(nom, p) {
  const chaine = CHAINES.find((c) => c.id === (p.get("chaine") ?? "films"));
  if (!chaine) throw REFUS.inconnu();
  const n = (cle, defaut) => Number(p.get(cle) ?? defaut);
  const decaler = (ms) => {
    etat.decalage += ms;
    vus = {};
    rediffuser();
  };
  if (nom === "avancer") decaler(n("s", 60) * 1000);
  else if (nom === "avant-fin") {
    const t = maintenant();
    decaler(passage(chaine, seqEnCours(chaine, t)).fin_ms - n("s", 20) * 1000 - t);
  } else if (nom === "programmer") {
    const { categorie, programmes } = chaine;
    const avant = programmes.slice(0, n("n", 0) % programmes.length);
    const deja = avant.reduce((s, p) => s + p.duree_s, 0) + n("s", 0);
    // Cent tours d'avance : le rang ne redevient jamais négatif. Sa jumelle se cale avec elle.
    categorie.zero = maintenant() - deja * 1000 + chaine.avance_ms - 100 * categorie.cycle_ms;
    seances.clear();
    vus = {};
    rediffuser();
  } else if (nom === "vitesse") {
    const t = maintenant();
    etat.vitesse = n("x", 1);
    etat.ancre = Date.now();
    etat.decalage = t - etat.ancre;
    rediffuser();
  } else if (nom === "refus") etat.refus = { code: p.get("code"), reste: n("fois", 1) };
  else if (nom === "abime") etat.abimes.add(`${chaine.id}/${seqEnCours(chaine, maintenant())}`);
  else if (nom === "court")
    etat.courts.set(`${chaine.id}/${seqEnCours(chaine, maintenant())}`, n("s", 28) * 1000);
  else if (nom === "perdre") seances.clear();
  else if (nom === "lenteur") etat.lenteur = n("ms", 0);
  else if (nom === "voisins") {
    etat.voisins[chaine.id] = n("n", 0);
    envoyer("spectateurs", { chaine: chaine.id, spectateurs: etat.voisins[chaine.id] });
  } else if (nom === "couper") {
    etat.coupure = { quoi: p.get("quoi") ?? "sse", jusqua: Date.now() + n("s", 5) * 1000 };
    for (const r of abonnes) r.destroy();
  } else if (nom === "remise") {
    etat = neuf();
    reglages = { langue: "vf", sous_titres: "auto", voyage: true };
    seances.clear();
    vus = {};
    rediffuser();
  } else if (nom !== "etat") throw new Refus(404, "inconnu", "Commande inconnue.");
  return {
    maintenant_ms: maintenant(),
    abonnes: abonnes.size,
    requetes: etat.requetes,
    reglages,
    seances: [...seances.values()].map((s) => ({
      chaine: s.chaine.id,
      seq: s.seq,
      audio: s.audio,
      incruste: s.incruste,
      codecs: s.codecs,
      derniere: s.derniere ?? null,
    })),
  };
}

async function traiter(q, r) {
  const url = new URL(q.url, "http://x");
  const chemin = decodeURIComponent(url.pathname);
  const m = q.method;
  const [, un, deux, trois, quatre] = chemin.split("/");
  if (un === "faux") return json(r, 200, commande(deux, url.searchParams));

  const coupe = etat.coupure.jusqua > Date.now();
  if (coupe && etat.coupure.quoi === "tout") return q.socket.destroy();
  if (un !== "api" && un !== "flux" && un !== "images" && un !== "fixes") {
    if (SITE) return fichier(r, SITE, chemin, ENTETES_SITE);
    return json(r, 404, { status: 404, code: "inconnu", detail: "Pas de site ici : npm run dev." });
  }
  const cle = `${m} /${un}/${un === "api" ? deux + (quatre ? "/" + quatre : "") : ""}`;
  etat.requetes[cle] = (etat.requetes[cle] ?? 0) + 1;

  if (un === "images") return fichier(r, EXEMPLES, deux, { "Cache-Control": "max-age=3600" });
  if (un === "fixes") return fichier(r, EXEMPLES, quatre, { "Cache-Control": "max-age=60" });
  if (etat.refus?.code === "interdit" && etat.refus.reste > 0) throw REFUS.interdit();
  if (m !== "GET" && !q.headers.origin) throw new Refus(403, "interdit", "Origine manquante.");

  if (un === "flux") {
    const s = seance(deux);
    s.vue = Date.now();
    const st = /^st-(\d+)\.vtt$/.exec(trois);
    if (st) {
      r.writeHead(200, { "Content-Type": "text/vtt; charset=utf-8" });
      return r.end(sousTitres(s, Number(st[1])));
    }
    const seg = /^(\d{1,5})\.ts$/.exec(trois);
    if (!seg || seg[1] * SEGMENT_S >= s.duree_s) throw REFUS.inconnu();
    const b = await fabriquer(s.chaine, s.seq, Number(seg[1]), s.audio, s.duree_s);
    return r.writeHead(200, { "Content-Type": "video/mp2t", "Cache-Control": "no-store" }).end(b);
  }

  const route = `${m} ${deux}${quatre ? "/" + quatre : ""}`;
  if (route === "GET antenne") return json(r, 200, voirAntenne());
  if (route === "GET health") return json(r, 200, { ok: true, base: true, grille: true });
  if (route === "GET moi")
    return json(r, 200, { id: "faux", prenom: "Camille", nom: "Camille", admin: true, reglages });
  if (m === "PUT" && deux === "moi" && trois === "reglages") {
    reglages = await corps(q);
    return json(r, 200, reglages);
  }
  if (route === "GET chaines/programmes") {
    const chaine = CHAINES.find((c) => c.id === trois);
    if (!chaine) throw REFUS.inconnu();
    const depuis = Number(url.searchParams.get("depuis"));
    const nombre = Math.min(24, Math.max(1, Number(url.searchParams.get("nombre") ?? 12)));
    const passages = Array.from({ length: nombre }, (_, i) => passage(chaine, depuis + i));
    return json(r, 200, { passages });
  }
  if (route === "POST seances") return json(r, 201, await ouvrir(await corps(q)));
  if (route === "POST seances/vie") {
    const s = seance(trois);
    s.vue = Date.now();
    s.derniere = await corps(q);
    return vide(r);
  }
  if (route === "POST seances/fin") {
    seances.delete(trois);
    return vide(r);
  }
  if (m === "GET" && deux === "flux" && quatre === "liste.m3u8") {
    const texte = liste(trois);
    r.writeHead(200, {
      "Content-Type": "application/vnd.apple.mpegurl",
      "Cache-Control": "no-store",
    });
    return r.end(texte);
  }
  if (route === "GET evenements") {
    if (coupe) return r.writeHead(503).end();
    r.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
    abonnes.add(r);
    r.on("close", () => abonnes.delete(r));
    return envoyer("antenne", voirAntenne(), [r]);
  }
  throw new Refus(404, "inconnu", "Route inconnue.");
}

createServer((q, r) => {
  traiter(q, r).catch((e) => {
    if (r.headersSent) return r.destroy();
    const refus = e instanceof Refus ? e : new Refus(500, "interne", String(e.message));
    if (!(e instanceof Refus)) console.error(e);
    json(
      r,
      refus.status,
      { status: refus.status, code: refus.code, detail: refus.message },
      { "Content-Type": "application/problem+json", ...refus.entetes },
    );
  });
}).listen(PORT, "127.0.0.1", () =>
  console.log(`Faux serveur : http://127.0.0.1:${PORT}${SITE ? ` (avec ${SITE})` : ""}`),
);
