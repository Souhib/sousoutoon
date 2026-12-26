# Architecture

sousoutoon+ diffuse une médiathèque Jellyfin comme de la télévision : dix chaînes, deux par catégorie, qui tournent en
permanence, qu'on prend en cours de route. Un seul serveur, accessible depuis un réseau Tailscale (« tailnet ») seulement.

```
navigateur ──443──▶ Caddy
                      ├─ /            fichiers du site
                      ├─ /images/*    images des programmes      ┐ le cache
                      ├─ /fixes/*     image récente par chaîne    ┘ (fichiers statiques)
                      ├─ /flux/*      forward_auth ▶ sousoutoon ; puis Caddy envoie le fichier
                      └─ /api/*       ▶ sousoutoon (Blood, 127.0.0.1:8350)
                                          ├─ PostgreSQL 17 (Docker, boucle locale)
                                          ├─ tailscaled (socket) : qui appelle ?
                                          ├─ Jellyfin (boucle locale) : catalogue, images, titres français
                                          └─ ffmpeg (processus enfants) ◀─ les fichiers vidéo, en lecture seule
```

## Décisions

1. **Serveur en Blood 0.0.19.** Un seul exécutable. Limite connue : un « trap » (dépassement, index hors bornes) tue tout
   le processus. D'où `Restart=always`, un état durable en base, et un client qui se reconnecte seul. Voir
   [ce que j'ai appris de Blood](blood.md).
2. **PostgreSQL 17**, pas le SQLite de Blood. Ce dernier marche, mais c'est un moteur jeune réécrit en
   Blood ; les données durables restent sur un moteur éprouvé. `test_on_checkout: true` (sinon une connexion morte rate une
   requête), `BIGINT` partout, SQL portable : les tests tournent sur `sql.sqlite.Memory`.
3. **La grille est la vérité.** `programmes(chaine, seq, debut_ms, fin_ms, …)` est un journal ; la
   mémoire du tirage se recalcule en le relisant. Le direct est virtuel : position = maintenant − début.
   Rien n'est encodé tant que personne ne regarde.
4. **Notre ffmpeg, pas celui de Jellyfin.** Copie sans réencodage quand le navigateur sait lire, ce qui est le cas le plus
   courant, sinon H.264 par la carte graphique, cadencé. Un transcodage qui part en rafale occupe toute la carte ; plusieurs des
   nôtres, non. Première image : 0,5 s en copie, 1 s sinon (2 à 3 s en HDR).
5. **Jellyfin peut tomber, la télé continue.** Catalogue, pistes, chemins et images sont gardés chez nous.
   Au moment de regarder, aucun appel à Jellyfin : l'index des images clés est lu dans le mkv (« Cues »).
   **Ne jamais demander `MediaSources` ni `MediaStreams` à Jellyfin, même par lots** : ces requêtes lui font ouvrir les fichiers,
   et un stockage réseau en panne fige alors ses fils. On ne lui demande que ce qui vient de sa base : `Path`, `ProviderIds`,
   `Overview`, `Genres`, `OriginalTitle`, `RunTimeTicks`, dates, étiquettes d'images.
   **Les pistes viennent de `ffprobe`**, lancé par nous : `video.examiner(item, chemin)` rend une `video.Source` (sous-titres
   externes du même dossier compris). Appelé à la préparation d'un programme, une fois par fichier (gardé en base, refait si le
   fichier change, voir « Quand un fichier change »), et à l'ouverture d'une séance si ce n'est pas encore fait.
   **Les images aussi se lisent d'abord chez nous** : souvent, ce sont des fichiers posés à côté du film (`fanart.jpg`,
   `<film>-poster.jpg`…). On les convertit depuis notre montage ; on ne demande à Jellyfin que celles qui n'y sont pas.
6. **Un montage à nous pour les fichiers** : lecture seule et `soft`, pour qu'un stockage réseau muet rende une erreur au lieu de
   tout figer. Son chemin est un réglage.
7. **Caddy porte les octets.** Blood décide (`/interne/flux`), Caddy envoie. Aucune vidéo dans Blood.
8. **Un flux partagé par programme**, jamais un par personne (« passe »), rendu dès que plus personne ne le suit.
9. **Le jeu passe avant la télé.** La machine peut aussi servir à jouer en streaming, avec la même carte graphique. Si
   `SOUSOUTOON_SALLES` dit où demander, le serveur sait quand une partie est en cours, et se fait petit.

## Les chaînes

Une **catégorie** est une bibliothèque Jellyfin, dont l'identifiant est un réglage. Une **chaîne** est une antenne. Chaque catégorie en
a deux : la première porte son identifiant, la seconde y ajoute `-2` (`films`, `films-2`).

| catégorie | nom | tirage |
|---|---|---|
| `series` | Séries | le premier épisode de chaque série, par cycles |
| `animes` | Animés | le premier épisode de chaque animé, par cycles |
| `dessins-animes` | Dessins animés | un titre au hasard (par cycles), puis un de ses épisodes au hasard (par cycles) |
| `films` | Films | un film au hasard, par cycles |
| `spectacles` | Spectacles | un spectacle au hasard, par cycles |

« Par cycles » : tout passe une fois, sur l'une ou l'autre des deux chaînes, avant qu'un titre revienne. La saison 0 des dessins
animés est exclue.

### Deux chaînes, une seule suite

Les deux grilles d'une catégorie se prévoient ensemble, en relisant les deux journaux (`programmation/grille.blood`) et s'écrivent en
une seule transaction. Ce qui tient toujours :

- **Jamais le même titre sur les deux en même temps**, même quand une grille se refait au milieu de l'autre. Seule exception : un seul
  titre au catalogue ; il passe alors sur les deux, plutôt que de laisser une antenne vide.
- **Le cycle est commun**, celui des épisodes d'un dessin animé aussi. Une chaîne qui se refait peut puiser dans le cycle suivant
  pendant que l'autre finit l'ancien : le numéro ne redescend jamais sur une chaîne, mais il n'est pas dans l'ordre des heures de l'une
  à l'autre.
- **Un demi-catalogue sépare deux passages d'un titre**, toutes chaînes confondues, passés et déjà prévus. Quand c'est impossible, on
  prend le titre le plus loin de ses autres passages.
- **La chaîne qui finit la première tire toujours la suivante.** Les tirages suivent donc l'ordre des heures, et la grille ne dépend pas du
  moment où on la prévoit.
- **Une chaîne qui naît ou se refait ne dérange pas l'autre** : elle tire entre ses programmes déjà prévus. Avec une poignée de titres
  (cinq au plus dans les essais), l'autre peut les occuper tous à la fois : alors seulement sa suite se refait aussi.
- **Une chaîne qui naît à côté d'une autre n'en reprend aucun titre déjà prévu**, tant qu'il en reste un autre à un demi-catalogue de
  distance, quitte à repasser l'un des siens. Trente-deux dessins animés ne remplissent pas douze heures sur deux chaînes : là, elle
  en reprend. Une chaîne qui se refait plus tard suit la règle ordinaire.

Un titre, un fichier et tout ce qu'on en sait (pistes, contrôle, refus) sont à la catégorie : dans `titres` et `fiches`, la colonne
`chaine` porte son identifiant. Ce qu'on apprend d'un fichier se montre donc sur les deux chaînes. La seconde n'a demandé aucune
migration : une version d'avant redémarre sur la même base, et ne voit que la première.

### Le premier épisode

Le premier épisode, en Séries et Animés, c'est S1E1. S'il manque, c'est S0E1, à condition d'être sorti avant tous les
épisodes connus de la saison 1 : certaines séries s'ouvrent vraiment par des épisodes spéciaux, alors qu'un bonus sort après la
série. Tout autre titre est écarté et listé dans `/api/status` : commencer par l'épisode 4 gâcherait la découverte.
Une date ne compte que si elle tombe sur une heure ronde. À un épisode qu'il n'a pas reconnu, Jellyfin donne l'instant où
le fichier a été fabriqué : un seul épisode ainsi daté dans la saison 1, et on ne conclut
rien. L'épisode 1 arrivé, il prend la place du hors-série, qui finit d'abord s'il est à l'antenne.
À l'écran, on écrit « Hors-série », jamais « saison 0 ».

Un fichier refusé (abîmé, absent) quitte le catalogue jusqu'à la date où il sera rejugé ; une image disque (`.iso`), tant
qu'un fichier lisible ne l'a pas remplacée.

## Le serveur (`backend/`, espace de travail Blood)

| paquet | rôle | dépend du monde ? |
|---|---|---|
| `programmation` | tirage, grille | non |
| `jellyfin` | réponses JSON → structures, règles des catégories | non |
| `depot` | migrations et requêtes | `sql.Db` |
| `video` | index mkv, choix copie/repli, commandes, passes, séances, images fixes, contrôle | processus, fichiers |
| `antenne` | exécutable : HTTP, SSE, identité, tâches de fond, assemblage | tout |

Tâches de fond : catalogue (tous les quarts d'heure et au démarrage), grille (toutes les minutes, 12 h d'avance),
préparation (images, titres français, contrôle et sous-titres des programmes à venir), suivi des fichiers (11 min), images fixes
(seulement si quelqu'un a la page ouverte : une toutes les deux secondes, chaque chaîne à son tour, donc vingt secondes pour les dix ;
le premier tour va plus vite, et une partie de jeu l'étire à deux minutes), ménage des passes, partie de jeu en cours ou non (15 s). Une échéance plus lointaine que
son propre pas veut dire que l'horloge de la machine a été corrigée en arrière : la tâche passe tout de suite.

Une bibliothèque que Jellyfin ne rend pas, ou que la base refuse, n'empêche pas de lire les autres : son ancien catalogue sert
encore, et l'alerte la nomme. Un élément dont un texte porte un caractère nul (PostgreSQL les refuse tous) est laissé de côté.
Une bibliothèque qui perd plus de la moitié de ses fichiers en moins de six heures, d'un coup ou par petits pas, a sans doute
perdu un disque : l'ancien catalogue sert encore six heures avant qu'on y croie. Qui se vide, on n'y croit jamais. On compte les
fichiers et non les titres : Jellyfin peut garder toutes ses séries et en avoir perdu les épisodes.

### Quand un fichier change

L'identifiant d'un élément de Jellyfin vient du chemin de son fichier. Deux cas, donc :

- **Autre chemin** (épisode renommé, `.iso` devenu `.mkv`) : un autre identifiant, tout neuf, sans refus ni pistes. L'ancien quitte le
  catalogue et la grille se refait à partir de sa première apparition. S'il est à l'antenne et que son fichier se lit
  encore, il va au bout. Le nouveau est tiré avec les autres, là où la grille n'est pas encore faite : souvent 12 h plus tard.
- **Même chemin** (fichier remplacé par une meilleure version) : le même identifiant, et parfois la même durée. Rien de ce qu'on
  demande à Jellyfin ne le dit. On garde donc, avec les pistes, la taille et la date du fichier lu (`fiches.empreinte`). Toutes les
  11 min, on les compare pour la grille à venir et les refusés. Changé : pistes, sous-titres, contrôle et refus sont oubliés, et tout
  est relu. L'empreinte entre aussi dans `Source.item`, le nom sous lequel la régie retient ce qu'elle apprend en diffusant (l'image
  finit plus tôt qu'annoncé, la copie échoue) : le nouveau fichier n'en hérite pas. Et un contrôle commencé sur l'ancien n'écrit rien
  s'il finit après le remplacement. L'index des images clés, gardé 10 min en mémoire, l'est sous ce nom et ce chemin ensemble.

Le catalogue se relit tous les quarts d'heure, et rien ne s'écrit si rien n'a bougé. Pendant une partie, il attend
la fin, six heures au plus. Mais on n'apprend que ce que Jellyfin sait : sur un stockage réseau, il ne voit pas les fichiers bouger, et
ne les découvre qu'à sa prochaine analyse. Un fichier de la grille qui disparaît, lui, n'attend personne : absent deux fois de suite à
11 min d'écart, il est refusé. Celui dont le dossier ne s'ouvre pas se dit une fois au journal, et les suivants sont regardés quand même.

### Vidéo

Ce que des essais sur de vrais fichiers ont appris. À respecter :

- **Copie** si mkv + SDR + non entrelacé + largeur ≤ 1920 + sans rotation + (h264 8 bits, ou hevc/av1 que le
  navigateur déclare) + des images clés régulières (30 s au plus entre deux) + un en-tête hevc entier (certains fichiers l'ont
  coupé : ffmpeg s'en passe, Chrome refuse le film). fMP4. **Repli** sinon : `h264_vaapi`, MPEG-TS, 3 s.
- Liste VOD complète, `EXT-X-START` à la position voulue. En copie, les bornes sont celles du muxeur `hls` et de
  Jellyfin : la première image clé ≥ échéance, échéances multiples de 1 s, lues dans les « Cues » du mkv.
- Mais ffmpeg compte ses échéances depuis son départ, pas depuis le début du programme : lancé au milieu, il ne
  coupe plus sur la liste. On lui fait donc couper **à chaque image clé** (`-hls_time 0.001`), on lit l'instant de
  chaque morceau (`tfdt`), et la régie colle ceux d'un même segment. Deux coupes sont toujours à 0,5 s au moins.
- L'index fait foi pour l'instant d'une image clé, pas ffmpeg, qui la date parfois trop tôt : pour boucher un trou
  (elle est seulement rangée à sa place), ou parce que deux durées arrondies se chevauchent, et il perd alors son décalage
  d'affichage (jusqu'à 330 ms). Dans ce cas la régie récrit ce décalage dans le morceau (`fmp4.blood`).
- Une image clé suivie d'une autre à moins de 0,3 s ne se vise pas : la passe part de la précédente, parfois plusieurs segments plus
  tôt. Ses premiers morceaux ne sont pas demandés, et ne disent pas qu'elle est en retard (`tete`). Prise pour telle, elle privait le
  film de copie pendant une heure, pour tout le monde.
- `movflags=+frag_discont+skip_sidx` : sans `skip_sidx`, ffmpeg date mal (jusqu'à 330 ms) l'image clé des hevc à GOP ouvert.
- Pas de premier segment copié en 4 s : on bascule en repli, et on s'en souvient une heure (une minute si c'est le disque).
- La carte décode h264 8 bits, hevc et av1. **Pas le mpeg2** : la nôtre l'annonce, mais rend des carrés verts avec un
  code 0. Mpeg2, mpeg4, vc1 et h264 10 bits se décodent par le processeur, qui suffit.
- Le repli coupe à des instants du fichier, donnés un par un (`-force_key_frames 15,18,21…`) : toutes les passes d'un même plan
  coupent sur la même image et la même trame de son. Une expression (`expr:gte(t,n_forced*3)`) compte depuis la première image de la
  passe : deux passes se rejoignaient à une ou deux trames de son près, et la fin du film partait dans un segment que la liste
  n'annonce pas. Le segmenteur suit chaque image clé (`-hls_time 0.001`), et l'encodeur n'en ajoute pas (`-g 1000`).
- Le repli part 250 ms avant son premier segment `n`, et cet élan tombe dans `(n-1).ts`, que personne ne demande. Le
  désentrelacement mange ses deux premières images et l'AAC rate sa première trame : c'est là qu'ils les perdent.
- **Une image garde l'instant que lui donne un mkv** (`-fps_mode vfr -enc_time_base 1:90000`), en h264, hevc et av1 non entrelacés.
  D'office, ffmpeg les range sur une grille à la cadence annoncée. Or un mkv sur quarante l'annonce de travers : « 23,81 » pour
  23,976 (42 ms au lieu de 41,7), « 30,3 » pour 29,97. Une image se perdait toutes les 6 s, ou se répétait toutes les 3 s, et deux
  passes ne se rejoignaient pas à la même.
  Ailleurs, la grille est juste et elle sert : un AVI ne rend rien quand l'image ne bouge pas, et ffmpeg comble ; un h264 entrelacé
  peut annoncer 50 trames pour 25 images, et l'encodeur, qui répartit son débit sur la cadence annoncée, n'en donnerait que la
  moitié. Hors mkv, elle cache aussi une recherche imprécise. Dans un m2ts, ffmpeg part jusqu'à une demi-seconde après l'instant
  demandé, et comble. Dans un AVI, il arrondit cet instant à une image près et en laisse passer une d'avant : elle prendrait la coupe
  du départ (voir ci-dessous), et les numéros glisseraient d'un. Ne pas juger là-dessus par `horloge_fichier` : des mkv dont l'index
  ne sert pas perdraient leur correction.
- La première image d'un programme en prend le début : certains fichiers ne commencent qu'à 0,1 à 0,5 s. Sur la grille, dans le
  filtre (`setpts`, après le désentrelacement), d'où que parte la passe. Quand les images gardent leur instant, à la sortie de
  l'encodeur (`setts`), en tête de programme seulement ; ailleurs, le départ de la passe est la première des coupes demandées. Une
  image n'en prend qu'une : sans aucune dans l'élan, la première prendrait celle du segment, et les numéros glisseraient d'un.
  `avoid_negative_ts` se coupe aussi dans les options du segmenteur, sinon la passe partie de zéro est décalée d'une image.
- **Jamais `-autoscale 0` tant que la taille de sortie dépend de l'entrée** (`cadre`). Si l'image change de taille en route, l'encodeur
  de la carte lit hors de sa mémoire, et la nôtre s'est bloquée pour toute la machine, jusqu'au redémarrage. Sans cette option,
  ffmpeg s'arrête proprement (code 218). Un défaut reste donc : un fichier fait de deux encodages mis bout à bout ne se convertit
  pas au-delà du raccord. Piste, jamais essayée : donner à `scale_vaapi` une taille en nombres, qu'un raccord ne peut pas changer.
- À la fin du fichier, ffmpeg vide le décodeur d'un coup dans les filtres, sans rien encoder entre-temps. Avec les dix surfaces d'usage,
  `scale_vaapi` en manque (« Cannot allocate memory », code 244) et les 13 à 16 dernières images se perdent. D'où un seul fil de
  décodage (chacun retient une image, et la carte n'en va pas plus vite) et vingt surfaces de plus par filtre. Pas en HDR : l'image
  y passe par la mémoire, rien ne se perd, et un seul fil retardait le sixième segment de 0,4 s.
- `deinterlace_vaapi` attend l'image suivante pour rendre chacune, et ne rend jamais la dernière : `tpad` la lui donne deux fois.
- Le repli lit à 1× avec 20 s d'avance : il n'est jamais suspendu, donc ne rattrape jamais en rafale. Parti dans la dernière
  minute d'un programme, il la fait d'un trait.
- L'index d'un fichier se garde 10 min en mémoire, et 6 lectures au plus à la fois : un stockage muet ne bloque pas les autres.
- `Source.duree_ms` est la fin de l'image, pas du fichier : le son dépasse parfois d'une minute. Si l'image finit
  encore plus tôt, la séance se dit perdue, et rouverte elle connaît la vraie fin. Une conversion partie après la dernière image
  n'écrit rien et sort en erreur (code 234, qui sert aussi à d'autres pannes) : on demande alors au fichier où il finit
  (`ffprobe`, un dixième de seconde). S'il lui reste une image, c'est bien une panne.
- Le son est toujours réencodé, sans trou : `aresample=48000,aresample=async=1:min_hard_comp=…:first_pts=…`. Le silence remplace ce qui ne
  se décode pas (un trou fige le navigateur), et le départ, multiple de 1024, donne les mêmes trames à toutes les passes.
  En deux temps, car `first_pts` se compte à la cadence d'entrée : un son à 44 100 Hz partirait près d'un dixième du programme trop tard.
- `min_hard_comp` : ffmpeg ne comble d'office que les trous de plus de 100 ms, et le son passe devant l'image de tout ce qu'il a
  laissé. Un TrueHD entamé en plein film donne une trame, puis rien pendant 10 à 100 ms ; un Blu-ray monté de plusieurs clips a un
  petit trou à chaque raccord, et l'un d'eux cumulait ainsi 90 ms d'avance. TrueHD : tout écart de 10 ms se comble, car son
  horloge est juste. Les autres : 60 ms. Plus bas, on hacherait un son sans défaut, car leur horloge tremble parfois d'une
  cinquantaine de millisecondes : à 10 ms, un film sain aurait eu huit silences et huit coupes par minute.
- Le son dure autant que l'image : `apad=whole_len=…` le prolonge en silence (un épisode se tait 38 s avant la fin,
  et la télé se figeait là). Mais ffmpeg n'apprend qu'un son est fini qu'au bout du fichier, et l'image l'attend jusqu'à 60 s
  (`-max_interleave_delta`) : devant un film dont la VF s'arrête neuf minutes avant l'image, rien ne sortait plus. On coupe donc
  juste avant la fin du son (`atrim`), et le silence vient tout de suite ; une passe qui part après cette fin prend son silence
  à une seconde entrée (`anullsrc`).
- Cette fin, `Piste.fin_ms` (0 : le son va au bout), vient de la balise `DURATION` du mkv dès l'examen, puis du contrôle, qui
  la mesure dans le fichier. Un son sans balise, dans un fichier pas encore contrôlé, garde l'ancienne attente.
- AAC réencodé : `tfdt` négatif au tout premier segment, à remettre à 0 avant de l'exposer.
- Numérotation des pistes : `index` est celui de ffmpeg (`ffprobe`). Les sous-titres externes commencent à 1000.
- Avance bornée : au-delà de 90 s devant le spectateur le plus avancé, la passe est suspendue
  (`SIGSTOP`), reprise sous 45 s (`SIGCONT`). Segments de plus de 5 min derrière le plus en retard : effacés.
- Dernier spectateur parti : ffmpeg arrêté tout de suite (SIGTERM, puis SIGKILL après 5 s), fichiers gardés 60 s.
- Séance en pause depuis 25 s sans demander de segment, ou muette depuis 60 s : sa passe est rendue ; la séance vit 30 min.
- Une copie qui change de passe (pause, passe perdue) en reçoit une qui repart un segment plus tôt : ffmpeg coupe le son
  un dixième de seconde avant l'image clé, et une passe qui commence juste là laisserait ce trou. Un repli a son élan pour cela.
- Dans une séance, seule la demande la plus récente choisit la passe : après un saut, une demande abandonnée par le
  navigateur tuerait sinon la passe de la suivante.
- Au plus 12 copies, et 3 replis à la fois dont 1 HDR. Pendant une partie de jeu : 1 repli, 0 HDR, pour les passes nouvelles
  seulement. Celles qui tournent finissent : couper un spectateur au milieu d'un film coûterait plus que ce que la partie y
  gagne. Une copie ne compte pas. Rejoindre une passe existante non plus. Ni les passes que suit seulement la personne qui demande
  (2 de trop au plus) : un saut ou un changement de langue ouvre la nouvelle séance avant de fermer l'ancienne, et un spectateur seul
  se refuserait la place à lui-même.
- Disque plein, ffmpeg écrit des segments vides et sort sans erreur. Un `.ts` vide suivi d'un autre arrête la passe, et le
  journal le dit ; un seul, suivi d'une fin sans erreur, ne dit rien.
- Pixels non carrés : le mkv le dit, l'image souvent pas, et Firefox ne regarde que l'image. La copie l'y écrit
  (`h264_metadata=sample_aspect_ratio`), sinon un dessin animé en 4/3 s'affiche écrasé.
- HDR : libplacebo rend en `yuv420p`, puis `hwdownload` et `hwupload`. Rendre en `nv12` donne une image noire et un code 0.
- ffmpeg sous `nice`, son propre groupe de processus, stderr dans un fichier borné.

### Préparation d'un programme

D'abord `video.examiner` pour tout programme de la grille à venir. Puis, pour chaque programme des 3 prochaines heures (au moins le
suivant), un à la fois, cadencé (`-readrate 25`) : lire tout le fichier en copie vers `framecrc`, extraire les sous-titres texte en
WebVTT. Ni `-copyts` (il fausse la durée lue), ni le muxeur `null` (il proteste à chaque paquet de TrueHD).
La même lecture mesure où finit chaque son.
Trop d'erreurs, durée incohérente ou fichier illisible : `refuse`, le titre sort du catalogue et la grille
se refait à partir de lui. Un programme pas encore contrôlé reste diffusable.

Un contrôle interrompu (stockage muet, disque plein, ffmpeg tué de l'extérieur, arrêt, partie de jeu qui commence) n'est pas un
verdict. L'essai est pourtant compté en base avant la lecture : un fichier qui tuerait le processus deux fois est écarté aussi,
mais jamais pendant qu'il passe. Rien ne se contrôle pendant une partie, et un contrôle en cours s'arrête quand elle commence.

Un stockage malade ne doit accuser aucun fichier. Un refus demande donc deux mauvais verdicts séparés d'au moins 90 s, et le stockage
répondant à la fin : `stat -f` l'interroge à chaque fois, quand un `test -d` se contenterait des attributs que NFS garde en
mémoire. Puis on cherche une autre cause : le dossier de la bibliothèque a disparu, des fichiers déjà lus ne se
lisent plus, 5 refus en une heure, un dixième de la catégorie déjà écarté. Une seule suffit pour ne rien écarter pendant un quart
d'heure et le dire (`refus_suspendus`).

Un refus n'est pas définitif : le fichier est rejugé au bout d'une heure s'il était absent, sinon d'un jour, puis deux, quatre,
jusqu'à trente, et tout de suite si le fichier est remplacé.

## Le site (`frontend/`)

| dossier de `src/` | rôle |
|---|---|
| `api` | types du contrat, les dix chaînes et leurs paires, appels, fil d'événements qui se reconnecte seul |
| `immeuble` | la façade : caméra, lumière, WebGL 2 sans bibliothèque, image fixe en repli. Le reste du site n'en connaît que `contrat.ts` |
| `tele`, `lecteur` | le poste : séances, hls.js, reprises, clavier, souris, plein écran. Sans React |
| `etat`, `temps` | magasin et adresses ; grille et mots français (logique pure, testée) |
| `corde`, `linge`, `decor` | la corde et sa pince, les draps, icônes et emblèmes |
| `vues` | façade, regarder, suite, panneaux, écriteaux |

- **La toile est devant, le film derrière.** La fenêtre peinte est un trou dans la toile : la vidéo passe derrière les
  montants et les têtes. Textes et vidéo prennent leur place dans la même image que la toile (`surLieux`).
- **La façade est rendue d'avance, sa lumière non.** Une scène 3D donne une carte de lumière grise par lampe
  (`atelier/immeuble/scene.py`) ; le navigateur les colore et les additionne, selon l'heure et l'image de chaque chaîne.
  Treize cartes (ciel, soleil, réverbères, dix télés) tiennent dans quatre textures, une par canal.
- **Une chaîne qui manque est une fenêtre éteinte.** Pendant une mise à jour, la page peut parler à un serveur qui n'en connaît que
  cinq : elle garde ce qu'elle savait des autres, et ignore celles qu'elle ne connaît pas (`rangerChaines`).
- **Une seule `<video>` affichée à la fois** : à deux, Chromium fait tomber la page à 30 images par seconde. La réserve se
  prépare cachée, et une copie de la dernière image tient l'écran pendant l'échange.
- **Firefox sur Mac et le HEVC** : jusqu'à sa version 163, il déclare illisible un flux qui commence par une image clé suivie
  d'images « orphelines » (RASL), ce qui arrive une fois sur trois. Le site les ôte du premier segment d'une lecture
  (`lecteur/orphelines.ts`) et, dans ces flux, ne saute jamais dans le tampon : il rouvre une séance.
- **Un décodeur qui tombe** (onglet longtemps caché, carte réveillée, image abîmée dans le fichier) se remplace sans rien
  convertir : même endroit, l'ancienne image restant à l'écran. Deux chutes en 20 s sur le même programme : on demande une
  conversion (« 1080 »), que ffmpeg mène à bien malgré l'image abîmée. Une troisième : panne. Une réouverture qui échoue avant sa
  première image compte aussi. Le programme se reconnaît à sa chaîne et à son numéro : déjà passé, il n'est plus dans la grille.
  En différé, une chute dans les 5 dernières secondes est la fin du programme. hls.js, lui, viderait la vidéo et tournerait en rond :
  on l'en empêche. Et Chrome met en pause une vidéo dont le décodeur tombe : cette pause-là n'est pas celle du spectateur.
- **Deux scripts** : le site, et hls.js, chargé au repos ou à la première entrée. Environ 115 Ko chacun, une fois compressés.
- Sans rien d'autre : `npm run faux` puis `npm run dev`. Le faux serveur joue le contrat entier et ses pannes (`/faux/…`).

## Réglages

Le serveur les lit une fois, au démarrage, dans des variables d'environnement. Une valeur qui manque ou ne ressemble à rien
l'empêche de partir, et le journal la nomme. Celles d'une installation vivent hors du dépôt : où les poser, et celles de la mise en
ligne, sont dans [`deploy/README.md`](../deploy/README.md).

| variable `SOUSOUTOON_…` | sans elle | ce qu'elle dit |
|---|---|---|
| `ORIGINE` | refus | l'adresse du site, `https://tv.exemple.fr`, exigée dans `Origin` pour toute écriture |
| `BD` | refus | `postgres://utilisateur@machine:port/base`, sans mot de passe |
| `BD_MDP`, `CLE_JELLYFIN` | refus | le chemin d'un fichier d'une ligne qui tient le secret |
| `BIBLIOTHEQUE_SERIES`, `_ANIMES`, `_DESSINS_ANIMES`, `_FILMS`, `_SPECTACLES` | refus | la bibliothèque Jellyfin de chaque catégorie, 32 chiffres hexadécimaux, toutes différentes |
| `ADMIN` | personne | l'adresse de connexion Tailscale de l'administrateur |
| `JELLYFIN` | `http://127.0.0.1:8096` | l'adresse de Jellyfin |
| `NAS` | `/mnt/nas-antenne` | le montage des fichiers vidéo (`/mnt/nas`, le nom courant d'un montage ordinaire, est refusé) |
| `DOSSIERS` | refus | où sont, sous ce montage, les dossiers que voit Jellyfin : `/media/films=Films:/media/series=Series` |
| `CACHE` | `/var/cache/sousoutoon` | les morceaux de vidéo et les images, voir plus bas |
| `TAILSCALED` | `/run/tailscale/tailscaled.sock` | la socket de Tailscale |
| `SALLES` | pas de jeu | où demander si une partie est en cours : une liste `[{"ouverte": true}]` |
| `PORT` | `8350` | le port, sur la boucle locale |
| `REVISION` | « inconnue » | un fichier qui tient le nom de la release |

### Le cache, partagé avec Caddy

| dossier | contenu | servi sous |
|---|---|---|
| `flux/` | segments des passes | `/flux/<jeton>/…`, après accord |
| `prep/` | sous-titres WebVTT, contrôles | `/flux/<jeton>/…`, après accord |
| `images/` | images des programmes, au nom jamais réemployé (gardées un an par le navigateur) | `/images/…` |
| `fixes/` | image récente par chaîne (gardée 150 s) | `/fixes/…` |

Tout autre fichier du cache est illisible de dehors. `/interne/flux` reçoit l'adresse demandée dans `X-Forwarded-Uri`
(paramètres compris) et rend 204 avec `X-Flux-Fichier`, chemin relatif au cache : `flux/…` ou `prep/…`, des
dossiers et un nom en `[A-Za-z0-9_-]`, une extension `mp4`, `ts` ou `vtt`. Caddy rend 502 pour toute autre valeur, et
transmet tel quel tout refus (corps et `Retry-After`).

## Sécurité

- Le site n'écoute que sur les adresses du tailnet, l'application que sur la boucle locale.
- Identité : `X-Forwarded-For` posé par Caddy → `whois` de tailscaled (gardé 60 s). Jamais les en-têtes
  `Tailscale-*`. Appareil étiqueté ou inconnu : 403. Sans cet en-tête, l'appel vient de la machine même : il n'a droit
  qu'à `/api/health` et `/api/status`.
- Toute écriture vérifie `Origin`. Corps ≤ 4 Kio.
- Le jeton de séance est opaque (≥ 128 bits), lié à la personne ; aucun chemin, identifiant de fichier
  ni clé Jellyfin ne sort. Noms sous `/flux/<jeton>/` : `i.mp4` (l'en-tête d'une copie), `^\d{1,5}\.(mp4|ts)$` et
  `^st-\d{1,5}\.vtt$`, rien d'autre.
- La clé Jellyfin et le mot de passe PostgreSQL arrivent par `LoadCredential`, jamais dans un argument
  de processus ni un journal.
- Bac à sable systemd : ni dossier personnel, ni autre stockage que le sien, ni Docker, ni réseau hors boucle locale ; de `/dev`,
  seulement la carte graphique.
