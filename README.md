# sousoutoon+

![Une façade au petit matin. Cinq stores, deux fenêtres allumées sous chacun, et dans chaque fenêtre une télé qui tourne.](docs/images/facade.jpg)

*L'accueil du site, chez moi, un matin de décembre. Chaque fenêtre montre ce qui passe à cet instant.*

Dans une médiathèque, il faut choisir. Une télé, on l'allume et quelque chose passe déjà.

sousoutoon+ fait une télé de ma médiathèque [Jellyfin](https://jellyfin.org). Dix chaînes diffusent en permanence, deux
par catégorie : Séries, Animés, Dessins animés, Films, Spectacles. On arrive en cours de route, et tout le monde voit la même chose
au même moment. On peut revenir au début du programme, regarder ce qui vient ensuite, puis rejoindre le direct.

L'accueil, c'est l'immeuble d'en face, un soir d'été. Chaque chaîne est une fenêtre allumée où une télé tourne, et la lumière
du film colore le mur. Pour regarder, on entre par la fenêtre. Pour changer de chaîne, on longe la façade. Quand quelqu'un
d'autre regarde, on voit sa tête devant l'écran. La suite des programmes sèche sur la corde à linge.

## Pourquoi : découvrir Blood

Le vrai but était de découvrir [Blood](https://github.com/anomalyco/blood) ([blood-lang.org](https://blood-lang.org)), un
langage compilé, sans ramasse-miettes, encore en pré-alpha. Sa particularité : la signature d'une fonction dit de quels services
elle se sert et quelles erreurs elle peut rendre.

Je voulais le voir à l'œuvre sur un projet complet, avec une API, une base de données, des tâches de fond, des ffmpeg à lancer et
à arrêter, des fichiers vidéo à ouvrir et à lire. Tout le serveur est donc en Blood. Le site est en TypeScript, avec React et
WebGL.

### Ce qui m'a plu

Les signatures, d'abord. `needs` nomme les services, `fails` les erreurs, et le compilateur refuse un oubli :

```rust
priv fn identifier(req: http.Request) -> Personne needs { Tailnet, std.sys.Stdio } fails { Rejet }

pub fn planifier(chaines: [Chaine], c: Catalogue, pol: Politique, maintenant_ms: i64) -> Vec<Plan> fails { Refus }
```

La première interroge [Tailscale](https://tailscale.com), le réseau privé qui relie les appareils de la maison, pour savoir qui
appelle, et peut écrire dans le journal. La seconde calcule les grilles d'une catégorie. Elle n'a pas de `needs`, donc ni horloge, ni
hasard, ni base de données : tout lui arrive en paramètre.

Les tests, ensuite, ne branchent rien. L'horloge, le disque, la base et Tailscale sont des services, et un test en fournit
d'autres. Dans cet extrait abrégé, huit jours passent en une ligne, et toute l'API répond sans réseau :

```rust
provide {
    std.sys.Clock.Test, sql.sqlite.Memory, std.sys.Random.Fixed, std.sys.MemFs, std.sys.Stdio.Null, http.SseHub.None,
    Carnet.EnMemoire, TailnetFactice, RegieFactice, AtelierFactice(true),
} {
    // …
    // Huit jours plus tard, il est trop vieux.
    avancer_l_horloge(8 * 86_400)
    assert code_de(ouvrir(s, "{\"chaine\":\"films\",\"seq\":0,\"position_ms\":0}")) == "404 inconnu"
}
```

Enfin, une bibliothèque n'a droit à rien, ni au réseau ni aux fichiers, tant que
[`workspace.blood`](backend/workspace.blood) et les `package.blood` ne le disent pas.

### Ce qui a coûté

Une erreur de calcul éteint tout. Un indice hors du tableau ou un dépassement d'entier arrête le processus entier, avec les dix
chaînes, et rien ne le rattrape. Il a fallu faire avec : ce qui vient de dehors se vérifie avant de se lire, la grille vit en
base, le serveur est relancé aussitôt et le site se reconnecte seul.

Il manque aussi des morceaux. La requête à Tailscale se fait sans bibliothèque, la vidéo et le HTTPS restent à Caddy, et j'ai pris PostgreSQL
plutôt que le SQLite de Blood. Et rien n'est promis avant la version 1.0 : ce projet reste sur la 0.0.19.

Le détail, essais à l'appui, est dans [Ce que j'ai appris de Blood](docs/blood.md).

## Comment ça marche

```mermaid
flowchart LR
    site["Le site<br>dans le navigateur"] <--> caddy["Caddy<br>HTTPS et fichiers"]
    caddy <-->|API| blood["Le serveur<br>en Blood"]
    blood -->|qui appelle ?| tailscale["Tailscale"]
    blood --> base[("PostgreSQL<br>la grille")]
    blood -->|catalogue| jellyfin["Jellyfin"]
    blood -->|lance et arrête| ffmpeg["ffmpeg"]
    ffmpeg -->|morceaux de vidéo| caddy
```

- **La grille est calculée d'avance**, au moins douze heures, et écrite en base. Les deux chaînes d'une catégorie se partagent les
  titres : jamais le même sur les deux à la fois, et aucun ne revient tant que les autres ne sont pas passés. Séries et Animés ne
  montrent que le premier épisode : cette télé est faite pour découvrir.
- **Le direct est une soustraction** : l'heure qu'il est, moins l'heure du début. Tant que personne ne regarde, rien n'est
  encodé.
- **L'image est copiée telle quelle** quand le navigateur sait la lire. Sinon la carte graphique la convertit. Deux personnes en
  direct sur la même chaîne partagent le même ffmpeg, tant qu'elles demandent la même image et le même son.
- **Jellyfin ne sert que de catalogue.** S'il tombe, les chaînes continuent.
- **La façade est une scène 3D calculée d'avance**, avec une image de lumière par lampe. Le navigateur les colore et les
  additionne en direct, selon l'heure et selon ce qui passe sur chaque chaîne.

![Un film en cours. En haut, cinq stores, avec les deux programmes de chacun. En bas, une corde à linge tendue du début à la fin du programme, avec une pince, une ampoule et le programme suivant qui pend.](docs/images/lecteur.jpg)

*Le même matin, sur la chaîne Films 1. La corde va du début à la fin du programme. La pince à linge dit où l'on en est, l'ampoule où
en est le direct : ici, au même endroit.*

![Un animé joue dans la fenêtre, sa fiche est écrite sur le volet, et dix affiches sèchent sur la corde avec leur heure.](docs/images/suite.jpg)

*La suite de la chaîne Animés 2, qui sèche sur la corde.*

![Deux écrans de téléphone. À gauche, la façade, un store par étage. À droite, un dessin animé, sa corde et la suite dessous.](docs/images/telephone.jpg)

*Sur un téléphone.*

## L'essayer

Pas besoin d'une médiathèque : un faux serveur joue toute l'API et fabrique la vidéo au vol, à partir d'images peintes par
[un script](frontend/outils/illustrations/peindre.py). Il faut Node 22.13 ou plus récent, et ffmpeg.

```sh
cd frontend
npm ci
npm run faux    # le faux serveur, à laisser tourner
npm run dev     # dans un second terminal, puis ouvrir http://127.0.0.1:5173
```

Ne pas s'attendre à de vrais films : une image glisse lentement, avec un compteur dans un coin et de faux sous-titres, sans aucun
son. `COMPTEUR=0 npm run faux` enlève le compteur, `BIPS=1 npm run faux` ajoute un bip par seconde.

La vraie installation demande un serveur Linux avec Jellyfin, PostgreSQL, Caddy, Tailscale et une carte graphique compatible
VAAPI. Les scripts de [`deploy/`](deploy/README.md) sont ceux que j'utilise, réglages à part : ils montrent comment je m'y prends,
et ne sont pas clés en main.

## Ce que ce dépôt n'est pas

Je ne cherche pas de contributions : je publie ce projet pour en montrer l'idée. Le code est là pour être lu, sans licence libre.
Il n'y a ici ni film ni série : seulement des captures d'écran, où les images et les titres restent à leurs ayants droit.
Ma télé, elle, est réservée à la maison : pas d'adresse à visiter.

## Pour creuser

- [Le dessin : l'immeuble d'en face](DESIGN.md), couleurs, gestes et mots
- [L'architecture](docs/architecture.md), les décisions et leurs raisons, et ce que les essais ont appris sur la vidéo
- [Ce que j'ai appris de Blood](docs/blood.md)
- [Le contrat de l'API](docs/api.md)

Les lettres sont en [Lalezar](https://github.com/BornaIz/Lalezar) et en [Beiruti](https://github.com/googlefonts/beiruti), sous
licence SIL Open Font 1.1, jointe [à côté des polices](frontend/src/polices).
