# Contrat de l'API

Source unique pour le backend et le site. Toutes les heures sont des millisecondes UTC. Erreurs :
`application/problem+json` `{ "status": 404, "code": "inconnu", "detail": "…" }`, `code` stable. Partout : 403 `interdit`
(hors du tailnet, `Origin` étrangère, réservé à l'administrateur) et 503 `interne` avec `Retry-After` (démarrage, base ou tailscaled muets).
Méthode inconnue : 405 `invalide`. Seul un corps de plus de 4 Kio répond en texte brut (413).

## Types

```ts
// Une catégorie est une bibliothèque ; une chaîne, une antenne. Chaque catégorie en a deux : la première porte son nom.
type CategorieId = "series" | "animes" | "dessins-animes" | "films" | "spectacles";
type ChaineId = CategorieId | `${CategorieId}-2`;

interface Passage {
  seq: number;              // rang dans la chaîne ; +1 = programme suivant
  chaine: ChaineId;
  debut_ms: number;
  fin_ms: number;           // = debut_ms du suivant
  titre: string;            // titre de la série ou du film, en français si connu
  titre_original: string | null; // seulement s'il diffère
  sous_titre: string | null;     // nom de l'épisode
  saison: number | null;    // 0 = hors-série : s'écrit « Hors-série », jamais « saison 0 »
  episode: number | null;
  annee: number | null;
  genres: string[];         // 0 à 3, en français
  resume: string | null;
  resume_langue: "fr" | "en" | null;
  images: { fond: string | null; affiche: string | null; logo: string | null };
                            // chemins /images/… ; présents seulement si le fichier existe
}

interface Fixe { url: string; prise_ms: number; couleur: [number, number, number] } // sRGB 0-255

interface Chaine {
  id: ChaineId;
  categorie: CategorieId;
  numero: 1 | 2;            // son rang dans la catégorie
  nom: string;              // celui de la catégorie, « Séries » pour les deux ; au site d'ajouter le numéro
  passages: Passage[];      // [0] = en ce moment, puis les 11 suivants
  spectateurs: number;      // vraies personnes, distinctes
  fixe: Fixe | null;
}

interface Antenne { maintenant_ms: number; version: number; chaines: Chaine[] }
                            // toujours 10 : series, series-2, animes, animes-2, dessins-animes, dessins-animes-2,
                            // films, films-2, spectacles, spectacles-2

interface Reglages {
  langue: "vf" | "vo";
  sous_titres: "auto" | "toujours" | "jamais";  // auto : seulement si l'audio n'est pas français
  voyage: boolean;          // mouvements de caméra
}
interface Moi { id: string; prenom: string; nom: string; admin: boolean; reglages: Reglages }

interface Piste { index: number; langue: string | null; nom: string }        // langue : ISO 639-1
interface SousTitre extends Piste {
  genre: "texte" | "image";
  force: boolean;
  url: string | null;       // texte : /flux/<jeton>/st-<index>.vtt, 404 tant que le programme n'est pas contrôlé
                            // (à redemander) ; null = image, ou piste sans une seule réplique
}
interface Seance {
  jeton: string;
  liste: string;            // /api/flux/<jeton>/liste.m3u8
  mode: "copie" | "repli";
  passage: Passage;
  position_ms: number;      // où commencer dans le programme
  duree_ms: number;
  audio: number | null;
  audios: Piste[];
  sous_titres: SousTitre[];
  sous_titre_defaut: number | null;
  incruste: number | null;
}
```

## Routes

| | | |
|---|---|---|
| GET | `/api/antenne` | `Antenne` |
| GET | `/api/chaines/{chaine}/programmes?depuis={seq}&nombre={1..24}` | `{ passages: Passage[] }`, passés compris |
| GET | `/api/moi` | `Moi` |
| PUT | `/api/moi/reglages` | corps et réponse `Reglages` |
| POST | `/api/seances` | ouvre une séance, voir plus bas |
| POST | `/api/seances/{jeton}/vie` | `{ position_ms, en_pause }` → 204, toutes les 20 s ; 404 = séance perdue, en rouvrir une |
| POST | `/api/seances/{jeton}/fin` | 204, compatible `sendBeacon` (corps vide ou texte) |
| GET | `/api/flux/{jeton}/liste.m3u8` | liste HLS VOD ; segments en `/flux/<jeton>/<n>.mp4` ou `.ts` |
| GET | `/api/evenements` | SSE |
| GET | `/api/health` | 200 `{ ok, base, grille }` ou 503 ; sans identité. `base` : elle a répondu il y a moins de 8 s ; `grille` : les dix chaînes diffusent |
| GET | `/api/status` | état détaillé `{ release, uptime_s, verdict, problems: [{key,severity,message}], … }`, boucle locale ou admin |
| GET | `/interne/flux` | pour Caddy seulement : 204 + `X-Flux-Fichier`, sinon 403/404/502/503 |

Un segment peut attendre 9 s que ffmpeg l'écrive. Ses refus : 404 `inconnu` (séance perdue, en rouvrir une à la même
position ; ou demande dépassée par une plus récente de la même séance, à ignorer), 502 `illisible`, 503 `complet` avec `Retry-After`.

`verdict` vaut `bon` ou `panne`. `problems` ne contient que ce qui demande quelqu'un : `jellyfin_muet`, `base_muette`,
`catalogue_refuse` (la base refuse un élément de Jellyfin), `antenne_vide` (une chaîne n'a rien à l'antenne),
`grille_courte` (moins de 6 h d'avance), `montage_absent`, `refus_suspendus` (des fichiers ne se lisent pas, mais la panne semble
ailleurs : aucun n'est écarté), `conversions_saturees` (levé après 5 min de calme). Un message nomme une chaîne « Séries 2 », une
bibliothèque « Séries ». Les titres sans épisode 1, ni hors-série qui en tienne lieu (`sans_episode`), et les fichiers écartés
(`refuses`), qui peuvent attendre des mois, ont leurs propres listes `[{categorie, nom, detail}]`, à côté de `chaines` (dix, où `titres`
compte ceux de la catégorie) et `pages_ouvertes`.

### Ouvrir une séance

```jsonc
// POST /api/seances
{
  "chaine": "films",
  "seq": 812,              // null = le programme en cours
  "position_ms": null,     // null = le direct (refusé si seq n'est pas le programme en cours)
  "codecs": ["hevc8", "hevc10", "av1", "av1_10"], // ce que le navigateur sait lire en plus du h264 8 bits
  "qualite": "auto",       // "auto" | "1080" | "720" | "480"
  "audio": null,           // index choisi ; null = selon les réglages
  "incruste": null         // index d'un sous-titre image à incruster
}
```

201 `Seance`. Refus : 404 `inconnu`, 409 `pas_encore` (programme à venir), 503 `complet` (trop de
conversions en cours, `Retry-After`), 502 `illisible` (fichier en panne ; le site propose la suite),
400 `invalide`. Les bornes : un programme passé reste ouvrable 7 jours ; un programme à venir l'est
**30 s avant son début**, avec `position_ms` à 0 : le site prépare ainsi le suivant et l'enchaîne sans coupure.

`en direct` n'existe pas côté serveur : c'est `position ≈ maintenant − debut_ms`, calculé par le site avec
l'écart d'horloge déduit de `maintenant_ms`.

### Événements (SSE)

`id` croissant ; à la connexion, toujours un `antenne` complet.

| event | données |
|---|---|
| `antenne` | `Antenne` |
| `chaine` | `Chaine`, à chaque changement de programme ou de grille |
| `fixe` | `{ chaine, fixe: Fixe }`, toutes les vingt secondes par chaîne ; plus vite au premier tour, plus lentement pendant une partie de jeu |
| `spectateurs` | `{ chaine, spectateurs }` |

## Règles de choix des pistes

- Audio : `audio` demandé, sinon réglage `vf` → première piste `fre`/`fra`, à défaut la première ;
  `vo` → première piste non française, à défaut la première.
- Sous-titre par défaut : `auto` → si l'audio retenu n'est pas français, le français complet, sinon rien
  (hors piste `force` française) ; `toujours` → le français ; `jamais` → aucun. Le texte passe avant l'image.
- Si ce sous-titre par défaut est une image complète (non `force`), et que la demande ne nomme ni `audio` ni `incruste`, il est
  incrusté d'office et `incruste` le dit ; si la place manque pour convertir, le programme s'ouvre sans lui.
