# Design : l'immeuble d'en face

Un soir d'été, on regarde la façade d'en face, quelque part au bord de la Méditerranée. Cinq stores,
dix fenêtres allumées, dix chaînes déjà en cours. Chaque télé éclaire le crépi de la couleur de ce qu'elle diffuse. Entrer sur
une chaîne, c'est traverser la fenêtre ; en changer, c'est longer la façade.

**L'espace, c'est la façade. Le temps, c'est la corde à linge** : la pince à linge est votre position,
l'ampoule est le direct, la suite des programmes sèche dessus.

La scène 3D et ses lumières se fabriquent dans `atelier/immeuble/` ; ce que le navigateur en fait est dans `frontend/src/immeuble/`.

## Trois distances, une seule caméra

`façade` → `regarder` (plein écran) → `suite` (la fenêtre de près, le volet, la corde). Retour ou Échap recule d'un cran : de la
suite au film, du film à la façade. Chaque vue a une adresse et une entrée d'historique : `/`, `/films`, `/films-2`, `/films-2/suite`.
Le bouton Retour du téléphone fait la même chose. Un lien vers une chaîne entre dans la chaîne.

## Couleurs

| nom | valeur | emploi |
|---|---|---|
| chaux | `#f6ead3` | textes |
| chaux passée | `#dccdb2` | textes secondaires |
| encre | `#231711` | texte sur ampoule |
| ampoule | `#ffc56b` | **le direct, et rien d'autre** |
| volet | `#0d2c4a` | panneau de la suite |
| Séries / Animés / Dessins animés / Films / Spectacles | `#8c3426` `#2f5d49` `#9a6114` `#255580` `#7a2640` | toile de store |

Ciel, soleil et réverbères suivent l'heure réelle. La lumière des télés suit la vraie image.

## Lettres

Lalezar pour le nom, les titres et les heures. Beiruti pour le texte et les commandes. Les deux en woff2,
réduites aux caractères utiles (français complet, chiffres, ponctuation). Heures : `22 h 17`. Durées :
`1 h 02`, `48 min`. Épisodes : « Saison 2, épisode 25 », ou « Hors-série » tout court ; jamais « saison 0 » ni « S0 E1 »,
y compris pour un lecteur d'écran. Apostrophes `’`, espace insécable avant `: ; ? !`. Jamais de petites capitales
espacées, jamais de tiret long. Tailles à 1080p : titre de façade 28 à 35 px, horaire 20 px ; plancher 16 px
partout. Les chiffres qui bougent sont tabulaires.

## Deux fenêtres sous un store

Une catégorie est un store, une couleur, une mire ; ses deux chaînes sont les deux fenêtres dessous. Partout dans cet ordre : Séries,
Animés, Dessins animés, Films, Spectacles, la première puis la seconde.

- Sur la façade, le nom s'écrit une fois, sur le store. Le numéro (« Séries 2 ») n'apparaît que là où il faut choisir : chaîne regardée,
  titre de l'onglet, lecteur d'écran.
- **Deux titres jumeaux ont les mêmes lettres, et leurs horaires sont à la même hauteur.** Le plus long décide pour les deux : une ligne tant
  que les lettres restent belles (les quatre cinquièmes de leur taille), deux ensuite, coupé au-delà. À côté d'un titre de deux lignes,
  celui d'une seule se pose contre son horaire.
- Une petite fenêtre porte un titre plus petit, et son horaire se réduit à « encore 1 h 03 ». Ses canapés et ses têtes sont plus petits aussi.
- Une toile basse (téléphone couché, zoom à 200 %) n'a que deux lignes. Un titre qui les prend toutes garde ce qui reste au bout,
  « 1 h 03 », ou le laisse au fil et à l'ampoule : jamais une durée coupée.
- Le nom peint appartient aux deux fenêtres : à gauche de son milieu, la première ; à droite, la seconde. Rien n'est sans effet.
- Une fenêtre sans programme est éteinte : sa toile est vide, et elle n'éclaire rien autour d'elle.

## La façade

- L'arrivée est un recul depuis une fenêtre, **une fois par jour au plus**, et **n'importe quel geste la termine
  aussitôt**. Sinon on ouvre directement sur la façade.
- Pas de vidéo sur la façade : les images fixes du serveur, renouvelées toutes les 20 s, en fondu.
  Au repos, et juste après un changement de programme, une image de programme (`fond`) tient lieu de fixe.
- La toile du balcon : titre, « commencé à 21 h 29, encore 1 h 03 », et le fil avec l'ampoule. Au survol, au focus
  ou à l'appui : « Ensuite à 22 h 40, Nosferatu », sur deux lignes s'il le faut, et la fenêtre s'éclaire pendant que les autres baissent.
  Une toile basse (téléphone couché, zoom fort) n'a de place que pour le titre et ce qu'il en reste.
- Les silhouettes sont de **vraies personnes** (`spectateurs`), une tête chacune, six au plus, dans le quart bas de la
  fenêtre. Personne : canapé vide. « 3 voisins devant la télé » seulement si c'est vrai ; sinon rien.
- Si on a quitté une chaîne en différé, la toile le dit : « vous en étiez à 12 min ».

## Regarder

- **Au repos, rien que le film.** Les commandes viennent au moindre geste et repartent après 3,5 s. Elles sont là à l'arrivée, un
  peu plus longtemps (4,5 s) : on voit tout de suite qu'on peut revenir au début.
- En haut, les cinq stores, et sous chaque nom ses deux chaînes, une ligne chacune : titre en cours, « fin 22 h 26 », et le fil avec
  l'ampoule. Quand la place manque, le titre se coupe et l'heure de fin reste entière ; elle ne s'efface que dans une colonne trop étroite
  pour les deux. Le store où l'on est descend un peu plus bas et prend son numéro ; une pince tient la ligne qu'on regarde.
- En bas : titre, ligne d'état, corde, commandes. Tout tient dans le film ou dessous, jamais à cheval. Le bas est
  assombri assez pour 4,5:1 quelle que soit l'image.
- Ligne d'état. En direct : « En direct, encore 1 h 02 ». En différé : « Vous êtes 48 min derrière le direct ».
  Sous la minute : « moins d’une minute avant la fin », partout où l'on dit ce qui reste.
- **La corde** : poulie gauche = début, poulie droite = fin, pince étiquetée « Vous, 48 min 12 s », ampoule = direct. Entre
  la pince et l'ampoule, la corde est ambre. Au survol ou en tirant : « reprendre à 21 h 52 » ; au-delà de l'ampoule :
  « pas encore passé », et la pince n'y va pas. Le programme suivant pend juste après la poulie droite, cliquable.
- Commandes : Pause · Revenir au début · **Revenir au direct** (seul bouton ambre plein, seulement en différé ; s'il mène à un autre
  programme, il le dit : « Revenir au direct : Nosferatu, depuis 12 min ») · Langue et sous-titres · Son · Plein écran · L’immeuble · Voir la suite.
- Les gestes s'écrivent un instant à l'écran : « Retour au début. Le direct continue sans vous. », « Vous êtes de nouveau en direct. »
- La rangée se serre quand la place manque : d'abord les mots de « Langue et sous-titres » et « L’immeuble », puis les autres ;
  jamais ceux du direct.
- Changer de flux (début, direct, chaîne) : la dernière image reste jusqu'à la première du nouveau flux. **Jamais de noir.**
- En direct, la fin d'un programme enchaîne seule sur le suivant, préparé d'avance. Une image qui finit un peu avant l'heure
  annoncée reste à l'écran avec « La suite à 21 h 04. », et le suivant part à son heure.
- **En différé, à la fin** : deux choix nets, « Rejoindre le direct » (par défaut, tout seul après 15 s) et « Voir la suite depuis son début ».
- Navigateur qui refuse le son : on démarre muet avec un vrai bouton « Activer le son ».
- Sous-titres dessinés par le site, remontés au-dessus de la corde quand les commandes sont là.

## Changer de chaîne

Stores, flèches haut/bas, glissement du doigt : les dix, dans l'ordre. Chiffres 1 à 5 : une catégorie ; le même encore, l'autre fenêtre du
store. Une touche tenue ne compte qu'une fois, sauf pour aller pas à pas. La caméra longe la façade 1,15 s ; chez la jumelle, un pas de côté devant
le montant, 0,7 s. **Le flux se charge dès le début du mouvement** (dès le survol d'un store). L'image fixe de la nouvelle chaîne est
posée dans sa fenêtre, la vidéo ne la remplace qu'à sa première image. Quatre changements en une seconde aboutissent proprement au
dernier. Réglage « sans voyage » ; `prefers-reduced-motion` l'impose : fondu bref.

## La suite

![Un programme joue dans la fenêtre. Sa fiche est écrite sur le volet, et les suivants pendent à la corde avec leur heure.](docs/images/suite.jpg)

Le programme continue de jouer dans la fenêtre. Les programmes pendent à la corde avec leur heure : serviette pour un court, drap pour un
long, affiche quand il n'y a pas de fond. En différé, le premier drap est « en ce moment », avec l'ampoule. On fait défiler les 11 suivants.
Viser un drap affiche sa fiche sur le volet, et ses boutons sont ceux du drap visé, puis « Retour à l’écran ». Un programme déjà commencé
peut se lancer depuis son début ; s'il passe en ce moment et qu'on est en différé, « Revenir au direct » vient d'abord. Un programme à
venir ne se lance pas : son heure est affichée. Un résumé qui n'existe pas en français laisse la place aux genres ; un long défile, et sa
dernière ligne pâlit tant qu'il en reste.

## Quand ça ne va pas

- Plus de 1,5 s d'attente : la fenêtre montre une mire peinte (`frontend/src/decor/mire-*.svg`, un emblème par catégorie), pas une roue.
- Les écriteaux se posent au bas de la fenêtre, sous l'emblème ; téléphone debout, ils s'écrivent sur le volet.
- Fichier en panne : « Ce programme ne passe pas. » et la suite proposée. Trop de monde en conversion : on le dit et on réessaie seul.
- Connexion perdue : le film continue tant qu'il a de l'avance ; un mot discret ; reprise seule.
- Sans WebGL ou contexte perdu : une image fixe de l'immeuble, jour et nuit, avec les mêmes commandes. L'encre des noms suit l'image montrée.
- 403 : « Cette télé est réservée au tailnet », sans détail technique.

## Téléphone et télé

![Sur un téléphone, la façade avec un store par étage, puis une chaîne : le film en haut, la corde et la suite dessous.](docs/images/telephone.jpg)

- Téléphone debout : film bord à bord (390 px sur 390), la corde et la suite dessous. L'épisode ou l'année se lit au bout de la ligne d'état.
  Dans les stores, trop étroits pour un titre, chaque chaîne est une petite fenêtre numérotée ; la sienne est allumée.
  Couché : une rangée de commandes et la corde, pas de stores ; on change de chaîne du doigt, ou par l'immeuble.
  Debout, `/films/suite` est une liste verticale sous le film : « Vous regardez » d'abord, sa fiche ouverte, puis la suite : heure, image,
  titre, et la fiche de celui qu'on touche.
- La façade défile verticalement, un store par étage, Films d'abord.
- Télécommande : flèches, Entrée, Retour suffisent à tout faire, panneaux compris : les flèches y parcourent les choix, Entrée choisit,
  Retour ferme. Sur la façade, gauche et droite longent l'étage, d'une jumelle à l'autre puis au store voisin ; haut et bas mènent à la
  fenêtre la plus en face. Le focus est la lumière de la fenêtre, plus un contour net.
  La touche Tab suit les étages comme on les voit : Séries, Films, puis ceux du bas ; sur un téléphone, Films d'abord.

## Interdits

Verre dépoli, néon, dégradé violet, cartes arrondies à ombre douce, roue de chargement, squelette gris, badge « LIVE » rouge clignotant,
faux chiffres, texte anglais dans l'interface, vocabulaire technique (« buffer », « stream », « transcodage »).
