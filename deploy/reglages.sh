# shellcheck shell=bash disable=SC2034
# Les réglages de cette installation, lus sur le serveur par les autres scripts (« source »). Ils
# vivent hors du dépôt, dans ~/.config/sousoutoon : deploiement.env pour la mise en ligne,
# service.env pour l'application. Modèles : les deux fichiers .env.example, à côté.
config=${SOUSOUTOON_CONFIG:-$HOME/.config/sousoutoon}
NAS_SOURCE='' CLE_JELLYFIN='' SALLES='' COEURS_EN_PARTIE='' SERVICE_CADDY='' ENV_CADDY='' VOISINS=''
# shellcheck source=/dev/null
if [[ -f "$config/deploiement.env" ]]; then source "$config/deploiement.env"; fi
CLE_JELLYFIN=${CLE_JELLYFIN:-$config/jellyfin.apikey}

# Ces valeurs entrent dans des unités systemd, par sed : rien qui ait un sens pour l'un ou l'autre.
simple() { [[ -n "$1" && "$1" != *[[:space:]\"\'\\%\&\|]* ]]; }
mal_regle() { echo "Réglage à revoir dans $config : $*" >&2; exit 1; }

# Avant de construire comme avant d'installer : mieux vaut un refus tout de suite qu'à mi-chemin.
verifie_reglages() {
    local b
    [[ -f "$config/deploiement.env" ]] || mal_regle "deploiement.env manque (modèle : deploy/deploiement.env.example)."
    [[ -f "$config/service.env" ]] || mal_regle "service.env manque (modèle : deploy/service.env.example)."
    [[ "$NAS_SOURCE" == ?*:/?* ]] && simple "$NAS_SOURCE" || mal_regle "NAS_SOURCE, attendu machine:/partage."
    [[ "$CLE_JELLYFIN" == /* && -f "$CLE_JELLYFIN" ]] && simple "$CLE_JELLYFIN" || mal_regle "CLE_JELLYFIN, attendu le chemin du fichier qui tient la clé."
    [[ -z "$SALLES" ]] || { [[ "$SALLES" == http://?* ]] && simple "$SALLES"; } || mal_regle "SALLES, attendu une adresse http://, ou rien."
    [[ -z "$COEURS_EN_PARTIE" || "$COEURS_EN_PARTIE" =~ ^[0-9]+([,-][0-9]+)*$ ]] || mal_regle "COEURS_EN_PARTIE, attendu une liste comme 2,3."
    for b in SERIES ANIMES DESSINS_ANIMES FILMS SPECTACLES; do
        grep -Eq "^SOUSOUTOON_BIBLIOTHEQUE_$b=[0-9a-fA-F]{32}\$" "$config/service.env" ||
            mal_regle "service.env, SOUSOUTOON_BIBLIOTHEQUE_$b, attendu les 32 caractères de l'identifiant Jellyfin."
    done
    grep -Eq '^SOUSOUTOON_DOSSIERS=/[^=:]+=[^=:]+(:/[^=:]+=[^=:]+)*$' "$config/service.env" ||
        mal_regle "service.env, SOUSOUTOON_DOSSIERS, attendu des paires comme /media/films=Films:/media/series=Series."
}
# Ce que demande --proxy, en plus.
verifie_porte() {
    [[ "$SERVICE_CADDY" =~ ^[A-Za-z0-9@_.-]+$ ]] || mal_regle "SERVICE_CADDY, attendu le nom du service systemd de Caddy."
    [[ -f "$ENV_CADDY" ]] || mal_regle "ENV_CADDY, attendu le chemin du fichier où Caddy lit CF_API_TOKEN."
}

# Une partie de jeu en streaming est-elle en cours sur la machine ? SALLES est l'adresse où le
# service de jeu rend la liste de ses salles, [{"ouverte": true}, …].
#   0 : oui    1 : non, ou pas de jeu sur cette machine    2 : pas de réponse
partie_en_cours() {
    local salles
    if [[ -z "$SALLES" ]]; then return 1; fi
    salles=$(curl -m 3 -fsS "$SALLES") || return 2
    grep -Eq '"ouverte": ?true' <<<"$salles"
}

# Une unité systemd, d'après son gabarit. Qui appelle a posé racine, domaine, config, port, port_bd
# et cache : le service en ligne et les bancs d'essai n'ont pas les mêmes.
rend() {
    sed -e "s|@ROOT@|$racine|g;s|@USER@|$USER|g;s|@CONFIG@|$config|g;s|@ENVFILE@|$config/service.env|g" \
        -e "s|@PORT@|$port|g;s|@PORT_BD@|$port_bd|g;s|@DOMAIN@|$domaine|g;s|@CACHE@|$cache|g;s|@CACHE_NOM@|${cache##*/}|g" \
        -e "s|@SALLES@|$SALLES|g;s|@CLE_JELLYFIN@|$CLE_JELLYFIN|g;s|@NAS_SOURCE@|$NAS_SOURCE|g" "$1"
}
