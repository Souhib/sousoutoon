# Mise en ligne

Tout se lance de son poste, tout se construit et tourne sur le serveur. Une release est un dossier ; « current » est un lien.

```
~/sousoutoon/releases/<id>/{bin,web,deploy,REVISION}    current, previous : liens
~/sousoutoon/shared/sauvegardes/                        *.dump
~/sousoutoon/shared/deploiement.log                     ce qu'ont dit toutes les installations
~/.config/sousoutoon/                                   les réglages, voir plus bas
/var/cache/sousoutoon/{flux,prep,images,fixes}
```

Ces scripts supposent un Linux avec systemd, Docker, Tailscale, Jellyfin, ffmpeg, une carte graphique VAAPI, Node, `jq`, Blood
0.0.19 dans `~/.blood`, et un Caddy qui sait parler au DNS de Cloudflare (`/usr/local/bin/caddy`, `/etc/caddy/Caddyfile`). Le
compte qui déploie se sert de `sudo` et de Docker.

## Les réglages

Rien de ce qui est propre à une installation n'est dans le dépôt. `deploy.sh` n'envoie que ce qui est commité : les réglages du
serveur se posent donc sur le serveur, une fois.

| fichier | où | ce qu'il dit | modèle |
|---|---|---|---|
| `deploy/local.env` | sur son poste, ignoré par git | le serveur, le dossier des releases, l'adresse du site | [`local.env.example`](local.env.example) |
| `~/.config/sousoutoon/deploiement.env` | sur le serveur | le partage du NAS, la clé Jellyfin, le jeu voisin, le Caddy | [`deploiement.env.example`](deploiement.env.example) |
| `~/.config/sousoutoon/service.env` | sur le serveur | l'administrateur, les cinq bibliothèques Jellyfin et où sont leurs fichiers | [`service.env.example`](service.env.example) |
| `~/.config/sousoutoon/jellyfin.apikey` | sur le serveur | la clé d'API de Jellyfin, sur une ligne | |
| `~/.config/sousoutoon/alertes.env` | sur le serveur, facultatif | `DISCORD_WEBHOOK_URL=…` ; sans lui, tout est dans le journal | |

Le mot de passe de la base se crée tout seul (`postgres.mdp`). Si un réglage manque ou ne ressemble à rien, `deploy.sh`
s'arrête avant la construction et le nomme.

## Première fois

```sh
ssh serveur install -d -m 700 .config/sousoutoon      # puis y poser les fichiers du tableau, en 0600
cp deploy/local.env.example deploy/local.env          # puis le remplir
deploy/deploy.sh --proxy                              # construit, installe, crée le DNS, ajoute le site à Caddy
```

Le premier démarrage charge le catalogue : dix minutes au plus, puis le script renonce et remet tout comme avant.

**La porte TLS est partagée.** Une seule application peut écouter sur le port 443 de l'adresse tailnet : un Caddy, qui sert aussi
d'autres sites. Chacun garde son propre fichier dans `/etc/caddy/`, et une ligne `import` dans le `Caddyfile` général.
`install-proxy.sh` pose les deux, et ne touche pas au reste. Si un autre projet recopie ce `Caddyfile` à chaque mise en service,
notre ligne doit être dans sa copie, seule sur la sienne : `import /etc/caddy/sousoutoon.caddy`. Sur une machine neuve,
installer notre site avant : tant que le fichier importé n'existe pas, Caddy refuse le tout.

## Mettre à jour

```sh
deploy/deploy.sh                # refuse si quelqu'un joue sur la machine ; --pendant-partie construit à l'étroit
```

Tests, sauvegarde de la base, bascule, contrôle. Au moindre échec la release d'avant revient seule, `compose.yml` compris. Les
séances en cours se rouvrent d'elles-mêmes. Si la liaison se coupe pendant l'installation, le serveur finit seul, retour en
arrière compris : `tail ~/sousoutoon/shared/deploiement.log`.

Si `caddy-*.template` a changé, ajouter `--proxy`. Recharger la porte ferme les WebSockets de tous les sites, donc coupe la
manette de qui joue en streaming : une partie en cours l'interdit, même avec `--pendant-partie`. La release est alors installée,
et le script donne la commande à relancer plus tard. Une porte déjà à jour n'est pas rechargée.

## Revenir en arrière

```sh
deploy/deploy.sh --rollback             # la précédente
deploy/deploy.sh --rollback <id>        # une des cinq gardées : ssh serveur ls sousoutoon/releases
```

La base ne bouge pas. Si la mise à jour avait changé son schéma, restaurer ensuite la sauvegarde `…-avant-deploiement`.

## Restaurer la base

Une sauvegarde par nuit (5 h 40, 14 jours), une avant chaque déploiement (90 jours). Sur le serveur :

```sh
ls ~/sousoutoon/shared/sauvegardes
bash ~/sousoutoon/current/deploy/restauration.sh ~/sousoutoon/shared/sauvegardes/<fichier>.dump
```

La base remplacée est renommée, pas effacée.

## Quand ça casse

| on voit | regarder |
|---|---|
| le site ne répond pas | `systemctl status sousoutoon`, `journalctl -u sousoutoon -n 50` |
| le site répond, pas l'API (502) | même chose : l'application est arrêtée ou refuse un réglage, le journal le nomme |
| une panne à comprendre | `curl -s 127.0.0.1:8350/api/status \| jq`, `journalctl -u sousoutoon-sentinelle -S today` |
| aucune vidéo, le reste marche | `grep nas-antenne /proc/mounts` ; `sudo systemctl start 'mnt-nas\x2dantenne.mount'` |
| la vidéo hésite | `systemctl status sousoutoon` (mémoire, ffmpeg en cours), une partie de jeu en cours |
| le site seul est muet, ses voisins répondent | `grep sousoutoon /etc/caddy/Caddyfile` : si la ligne manque, `deploy/deploy.sh --proxy` |
| des titres manquent | `/api/status`, liste `refuses`, et l'alerte `refus_suspendus` ; pour lever les refus, voir plus bas |
| rien, pour personne, ni les voisins | la porte partagée : `systemctl status` et `journalctl -n 50` sur le service de Caddy |

Les fichiers se lisent sur un montage à nous, `/mnt/nas-antenne`, en lecture seule. Un montage ordinaire attend sans fin un NAS
éteint ; celui-ci rend une erreur, et la télé le dit. L'application refuse d'ailleurs `/mnt/nas`, le nom habituel de l'autre.
Si le NAS était éteint au démarrage, la sentinelle redemande le montage toutes les 5 minutes et le service le voit arriver sans
redémarrer. S'il s'éteint alors qu'il est monté, un redémarrage du service peut échouer jusqu'à son retour ; systemd réessaie
sans fin.

Un fichier écarté est rejugé de lui-même : au bout d'une heure s'il était absent, sinon d'un jour, puis deux, quatre, jusqu'à
trente. Tout de suite s'il change de chemin ou de durée dans Jellyfin. Pour ne pas attendre, sur le serveur (relu dans la minute) :

```sh
docker exec sousoutoon-postgres psql -U sousoutoon -c "UPDATE fiches SET revoir_ms = 0 WHERE revoir_ms IS NOT NULL"    # AND chaine = 'animes'
```

## Répéter sans rien installer

Sur le serveur, dans une copie du dépôt
(`rsync -a --exclude node_modules --exclude .blood --exclude .git ./ serveur:essai-sousoutoon/depot/`) :

```sh
bash deploy/construire.sh ~/essai-sousoutoon/releases/essai essai      # la vraie construction, tests compris
python3 -I deploy/essais/porte.py                                      # Caddy : fichiers, refus, attaques
bash deploy/essais/installation.sh                                     # bascule, retour en arrière, porte, sentinelle ; tout est faux autour
bash deploy/essais/unite.sh <film SDR> <film HDR>                      # bac à sable systemd et ffmpeg (chemins /mnt/nas-antenne/…)
bash deploy/install-proxy.sh <copie du dépôt> <dossier d'essai> tv.exemple.fr --essai    # écrit et valide la configuration Caddy, à côté
```

Et pour toute l'application, à travers une porte d'essai (8421), avec sa propre base et de faux voisins :

```sh
bash backend/outils/essai.sh demarrer                                  # puis etat, arreter ; `demarrer` recompile et relance
python3 -I backend/outils/client.py                                    # joue tout docs/api.md, un quart d'heure et plus
```

De son poste, `ssh -N -L 8421:127.0.0.1:8421 serveur`, puis `SOUSOUTOON_API=http://127.0.0.1:8421 npm run dev` dans `frontend/`.
