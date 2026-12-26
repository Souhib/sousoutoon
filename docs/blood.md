# Ce que j'ai appris de Blood

[Blood](https://github.com/anomalyco/blood) est un langage compilé, sans ramasse-miettes, encore en pré-alpha. Le serveur de
sousoutoon+ en compte environ 7 600 lignes, réparties en cinq paquets, et 4 800 de plus pour ses 223 tests.

Tout ce qui suit vaut pour la **version 0.0.19**, en décembre 2026, et vient du code de ce dépôt, de la documentation livrée avec
le compilateur ou de petits essais. Le langage change vite, sans promesse de compatibilité avant la 1.0 : une remarque peut déjà
être périmée.

## Ce qui marche bien

### La signature dit tout

`needs` nomme les services dont une fonction se sert, `fails` les erreurs qu'elle peut rendre. Le compilateur refuse un appel à
l'horloge ou une erreur qu'on aurait oublié d'écrire, et indique quoi ajouter.

```rust
/// Un échange HTTP/1.1 complet sur une socket Unix, sous un seul délai.
priv fn echanger_unix(chemin: str, requete: str) -> http.Reply
    needs { std.sys.Net, std.sys.Poll, std.sys.Clock } fails { SansIdentite }
```

Un `needs` remonte jusqu'à qui fournit le service, avec `provide`. En pratique, tout se branche à un seul endroit, dans
[`main.blood`](../backend/antenne/main.blood), et le reste du code ignore d'où viennent la base, Jellyfin ou ffmpeg.

Les règles de tirage et la grille ([`programmation`](../backend/programmation/grille.blood)) n'ont aucun `needs`. L'heure et la
graine du hasard sont des paramètres, donc une même grille se recalcule à l'identique, dans un test comme en service.

### Les droits, paquet par paquet

Chaque `package.blood` peut borner ce que son code a le droit d'ouvrir lui-même : les fichiers, le réseau, l'horloge, les
processus. `caps: []` n'accorde rien. Un paquet ainsi borné peut encore demander l'heure à qui l'appelle, mais il doit l'écrire dans
ses signatures ; s'il tente de la prendre, la compilation s'arrête :

```
cannot provide `std.sys.Clock.Live`: package does not declare capability `.Clock`
```

Une bibliothèque venue de dehors, elle, n'a rien par défaut. Ses droits se lisent dans [`workspace.blood`](../backend/workspace.blood),
jusqu'au chemin par lequel elle les obtient : ici, la partie réseau de `tls`, et seulement quand c'est `pg` qui s'en sert.

```rust
Grant { via: ["pg", "tls.io"], caps: [.Fs, .Net] }
```

### Des tests sans rien brancher

La bibliothèque standard fournit une horloge qu'on avance à la main, un disque en mémoire et un hasard fixe. Le paquet `sql`
ouvre un SQLite en mémoire, et `http` un faux serveur qui appelle les routes directement. Les tests de l'API
([`site_tests.blood`](../backend/antenne/site_tests.blood)) couvrent ainsi une semaine de programmes, une base muette ou un fichier
abîmé, sans port ouvert, sans attente et sans film.

Le paquet `verify` tire des scénarios au hasard et réduit un échec à un petit exemple. La grille y passe des vies entières : le temps
avance, recule ou saute neuf jours, des titres entrent et sortent. Après chaque pas, elle doit rester sans trou, et un second calcul ne
doit rien changer.

[`mutants.py`](../backend/outils/mutants.py) éprouve les tests eux-mêmes : il glisse une faute dans la logique et vérifie qu'au moins un
test échoue. Les 28 fautes essayées ont toutes été vues.

### On n'oublie pas un processus

Un type peut être « linéaire » : sa valeur doit être rendue ou confiée à quelqu'un, exactement une fois. Un processus lancé en est un.
Laisser un ffmpeg derrière soi en sortant d'une fonction ne compile pas (`linear_not_consumed`).

Les tâches suivent la même idée. `scope` attend toutes celles qu'on a lancées avec `fork` : à l'arrêt, le serveur annule les siennes
et sort quand elles ont fini.

### Le reste

- `@derive(std.Json)` lit et écrit les structures. Un champ inconnu est ignoré, un `Option` absent vaut `.None`.
- Dans `sql"… WHERE id = $id"`, `$id` est une valeur liée, pas du texte collé.
- Le serveur tient en un exécutable de 4,6 Mo.

## Ce qui coûte

### Le « trap »

Un indice hors bornes, un débordement d'entier, une division par zéro, une tranche qui coupe un caractère en deux ou un verrou repris
par qui le tient déjà arrêtent **tout le processus** (sortie 101). Rien ne les rattrape, pas même quand ils arrivent dans une tâche à
part, et les `defer` ne s'exécutent pas.

Pour un serveur qui lit des fichiers vidéo parfois abîmés, c'est la contrainte principale. Trois réponses :

**Ce qui vient de dehors se vérifie avant de se lire.** Dans [`mkv.blood`](../backend/video/mkv.blood), une position lue dans le
fichier ne s'additionne que par `somme`, et un octet isolé ne se lit que par `octet`. Les deux rendent une erreur ordinaire :

```rust
priv fn somme(a: u64, b: u64) -> u64 fails { Abime } {
    a.checked_add(b) catch { std.Overflow { .. } => fail Abime { detail: "position impossible" } }
}

priv fn octet(o: [u8], a: u64) -> u64 fails { Abime } {
    exiger(a < o.len(), "fin prématurée")?
    o[a].to_u64()
}
```

Les petits décalages, dans un morceau déjà lu, restent des additions ordinaires : ils ne peuvent pas déborder. Et une tranche ne se
prend qu'une fois sa fin comparée à la longueur du morceau.

**Une chute doit passer inaperçue.** La grille est en base, systemd relance le serveur aussitôt, et le site rouvre sa séance là où il en
était.

**Un fichier qui fait tomber le serveur ne doit pas recommencer.** Chaque contrôle est compté en base avant de commencer : deux essais
jamais finis, et le fichier est écarté.

À savoir aussi : une conversion trop étroite ne s'arrête pas, elle coupe. `(300u64).to_u8()` vaut 44, sans un mot.

### HTTP

- **Le client ne passe pas par une socket Unix**, or c'est ainsi que Tailscale répond à « qui appelle ? ». La requête est écrite en
  toutes lettres dans [`tailnet.blood`](../backend/antenne/tailnet.blood), et `http.parse_reply` lit la réponse. `std.sys.Unix` n'étant
  pas partageable entre ouvriers, il est fourni au point d'appel.
- **Le relais (`Outcome.Pipe`) retire `Content-Length`.** Pour de la vidéo, c'est gênant. Caddy envoie donc les fichiers, après avoir
  demandé au serveur si la personne y a droit.
- **Un ouvrier est pris tant qu'il attend.** Toute route qui touche à la base, à Tailscale ou à ffmpeg occupe le sien. Il y en
  a 48, bien plus que de monde dans la maison.
- **Publier un événement ne réveille personne.** `SseHub.publish` met en file ; depuis une tâche de fond, il faut appeler ensuite
  `ServerHandle.wake()`. Et s'abonner se fait dans `on_send`, quand la connexion est devenue un flux.
- **32 en-têtes et 8 Kio au plus par requête.** Un navigateur bavard derrière un proxy s'en approche : Caddy retire ceux qui ne servent
  pas.

### SQL

- **Le SQLite est réécrit en Blood**, et relit parfois toute une table sans le dire : `max(x)` avec une borne, une borne en
  sous-requête, `JOIN … ORDER BY … LIMIT`, un `UPDATE` ou un `DELETE` par clé texte. Rien ne se voit sur une base neuve. Sur un an de
  programmes, la même question prenait 21 ms au lieu de 0,1 selon la façon de l'écrire ([`fiches.blood`](../backend/depot/fiches.blood)).
- **La base durable est donc PostgreSQL**, et le même SQL tourne sur SQLite dans les tests. Il faut demander au bassin d'essayer chaque
  connexion avant de la prêter (`test_on_checkout`), sinon la première requête après un redémarrage de PostgreSQL échoue.

### L'écriture

- `match try f() {` ne se lit pas : il faut `match (try f()) {`.
- Pas de `?` entre un `fork` et l'attente de sa tâche : elle est linéaire, elle aussi, et une sortie anticipée l'oublierait.
- La cryptographie et le TLS de Blood n'ont pas été audités, et le projet demande de ne pas s'en servir en production. Le serveur
  n'écoute que sur la machine elle-même, et Caddy porte le HTTPS.

## Ce qui a été mesuré

Avant de se lancer, un prototype (l'API, le fil d'événements et le relais) a tourné 13 minutes avec 200 navigateurs simulés et 50
requêtes par seconde : aucune erreur, 99 % des réponses en moins de 2 ms hors catalogue, 14 Mo de mémoire. Le simulateur était sur la
même machine. C'est une mesure faite une seule fois, sur autre chose que la version d'aujourd'hui, et son banc n'est pas dans ce
dépôt : cela m'a dit que l'idée tenait, rien de plus.

Ce qui n'est pas prouvé : la tenue sur des mois, une vraie coupure de courant, et la prochaine version de Blood.

## Les commandes

Dans `backend/`, avec Clang 16 ou plus récent :

```sh
export PATH=$HOME/.blood/bin:$PATH
blood check && blood lint
blood test --release
blood build --release antenne.main -o bin/sousoutoon
```

`--release` partout : sans lui, chez moi, les tests échouent à l'édition de liens.
