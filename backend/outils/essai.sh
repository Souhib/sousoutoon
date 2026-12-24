#!/usr/bin/env bash
# Sur le serveur, dans une copie du dépôt : la télé entière sur un banc d'essai, à côté de la vraie.
#   essai.sh demarrer     construit, puis (re)lance la base, l'application et la porte
#   essai.sh etat
#   essai.sh arreter      arrête tout et efface tout, base comprise
#
# De son poste, à la racine du dépôt :
#   rsync -a --delete --exclude .blood --exclude node_modules --exclude .git ./ serveur:essai-sousoutoon/depot/
#   ssh serveur bash essai-sousoutoon/depot/backend/outils/essai.sh demarrer
#   ssh -N -L 8421:127.0.0.1:8421 serveur        puis http://127.0.0.1:8421
#
# Les réglages sont ceux de la vraie (~/.config/sousoutoon), ports, base et cache à part. L'application
# tourne sous les propriétés de deploy/sousoutoon.service.template, la porte sous
# deploy/caddy-corps.template et la base sous deploy/compose.yml. Trois écarts, tous dans la porte :
#   - tout le monde y est le propriétaire de la machine ; l'en-tête X-Essai-Adresse choisit quelqu'un d'autre ;
#   - 100.64.0.1 à 100.64.0.9 sont neuf voisins inventés (voisins.py), pour regarder à plusieurs ;
#   - le site servi par Vite (port 5173) est accepté comme le nôtre.
set -Eeuo pipefail
ici=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
depot=$(cd "$ici/../.." && pwd)
banc=$(dirname "$depot")/banc
nom=sousoutoon-banc
source "$depot/deploy/reglages.sh"
vrais_reglages=$config/service.env
# Ce que lit « rend » : tout est au banc, sauf la clé Jellyfin et le jeu voisin.
racine=$banc config=$banc/config cache=/var/cache/$nom port=8420 port_bd=8432 domaine=essai.invalid
porte=8421
export PATH="$HOME/.blood/bin:$PATH"

base() { SOUSOUTOON_CONFIG=$banc/config SOUSOUTOON_PORT_BD=$port_bd docker compose -p "$nom" -f "$banc/compose.yml" "$@"; }
arrete() { for u in "$@"; do sudo systemctl stop "$u" 2>/dev/null || true; sudo systemctl reset-failed "$u" 2>/dev/null || true; done; }

construire() {
    mkdir -p "$banc"/{current/bin,current/web,shared/web/assets,shared/sauvegardes,config}
    chmod 700 "$banc/config"
    cd "$depot/backend"
    nice -n 10 blood pkg fetch
    nice -n 10 blood check
    nice -n 10 blood build --release --frozen antenne.main -o "$banc/sousoutoon.neuf"
    mv -f "$banc/sousoutoon.neuf" "$banc/current/bin/sousoutoon"
    echo essai >"$banc/current/REVISION"
    if [[ -f "$depot/frontend/dist/index.html" ]]; then
        rm -rf "$banc/current/web"
        cp -R "$depot/frontend/dist" "$banc/current/web"
        cp -R "$banc/current/web/assets/." "$banc/shared/web/assets/"
    fi
}

lancer_base() {
    sed "s/container_name: .*/container_name: $nom-postgres/" "$depot/deploy/compose.yml" >"$banc/compose.yml"
    if [[ ! -f "$banc/config/postgres.mdp" ]]; then (umask 077; openssl rand -hex 24 >"$banc/config/postgres.mdp"); fi
    base up -d --wait
}

lancer_voisins() {
    arrete "$nom-voisins"
    sudo systemd-run --quiet --collect --unit="$nom-voisins" --uid="$USER" -- /usr/bin/python3 -I "$ici/voisins.py" "$banc/tailscaled.sock"
    for _ in {1..50}; do if [[ -S "$banc/tailscaled.sock" ]]; then return; fi; sleep 0.1; done
    echo "Le relais d'identité ne démarre pas." >&2
    return 1
}

lancer_application() {
    local options
    # Le propriétaire de la machine est l'administrateur, comme en service.
    (umask 077; { grep -E '^SOUSOUTOON_(BIBLIOTHEQUE_|DOSSIERS=)' "$vrais_reglages"; tailscale status --json | jq -r '"SOUSOUTOON_ADMIN=" + .User[.Self.UserID | tostring].LoginName'; } >"$banc/config/service.env")
    mapfile -t options < <(rend "$depot/deploy/sousoutoon.service.template" |
        sed -e "s|https://$domaine|http://127.0.0.1:$porte|g;s|/run/tailscale/tailscaled.sock|$banc/tailscaled.sock|g" |
        sed -n '/^\[Service\]/,/^\[Install\]/p' | grep -E '^[A-Z]' | grep -v '^ExecStart=' |
        # Une unité passagère ne développe pas « %d ».
        sed "s|%d|/run/credentials/$nom.service|g;s/^/--property=/")
    arrete "$nom"
    sudo systemd-run --quiet --collect --unit="$nom" --property=StartLimitIntervalSec=0 "${options[@]}" -- "$banc/current/bin/sousoutoon"
}

lancer_porte() {
    local appareil
    # Un autre de ses appareils, comme en service.
    appareil=$(tailscale status --json | jq -r '.Self.UserID as $moi | [.Peer[] | select(.UserID == $moi)][0].TailscaleIPs[0]')
    {
        printf '{\n\tadmin off\n\tauto_https off\n\tpersist_config off\n}\n'
        printf 'http://:%s {\n\tbind 127.0.0.1\n' "$porte"
        printf '\t@anonyme not header X-Essai-Adresse *\n\trequest_header @anonyme X-Essai-Adresse %s\n' "$appareil"
        printf '\t@vite header_regexp Origin ^http://(127\\.0\\.0\\.1|localhost):(5173|%s)$\n\trequest_header @vite Origin http://127.0.0.1:%s\n' "$porte" "$porte"
        sed -e "s|@PORT@|$port|g;s|@CACHE@|$cache|g;s|@ROOT@|$banc|g" \
            -e 's|^\(\t*\)header_up -Priority$|&\n\1header_up X-Forwarded-For {header.X-Essai-Adresse}|' "$depot/deploy/caddy-corps.template"
        printf '}\n'
    } >"$banc/Caddyfile"
    arrete "$nom-porte"
    sudo systemd-run --quiet --collect --unit="$nom-porte" --uid="$USER" --setenv=HOME="$banc/caddy" -- \
        /usr/local/bin/caddy run --config "$banc/Caddyfile" --adapter caddyfile
}

etat() {
    local u groupe
    for u in "$nom" "$nom-porte" "$nom-voisins"; do printf '%-24s %s\n' "$u" "$(systemctl is-active "$u" || true)"; done
    printf '%-24s %s\n' "$nom-postgres" "$(docker inspect -f '{{.State.Status}}' "$nom-postgres" 2>/dev/null || echo absent)"
    printf 'santé, par la porte       '; curl -s -m 5 "http://127.0.0.1:$porte/api/health" || echo muette
    echo
    groupe=/sys/fs/cgroup$(systemctl show "$nom" -p ControlGroup --value)
    if [[ -f "$groupe/cgroup.procs" ]]; then
        printf 'ffmpeg en cours          %s\n' "$(pgrep -x ffmpeg | grep -cFxf "$groupe/cgroup.procs" || true)"
        printf 'mémoire du service       %s Mio, redémarrages %s\n' "$(awk '/^anon /{print int($2 / 1048576)}' "$groupe/memory.stat")" \
            "$(systemctl show "$nom" -p NRestarts --value)"
    fi
}

case "${1:-}" in
demarrer)
    construire
    lancer_base
    lancer_voisins
    lancer_application
    lancer_porte
    echo "Attente de la grille (le catalogue se charge la première fois)…"
    for _ in {1..600}; do if curl -fs -m 2 "http://127.0.0.1:$port/api/health" >/dev/null; then break; fi; sleep 1; done
    etat
    echo "De son poste : ssh -N -L $porte:127.0.0.1:$porte $USER@$(hostname)   puis http://127.0.0.1:$porte"
    ;;
etat) etat ;;
arreter)
    arrete "$nom-porte" "$nom" "$nom-voisins"
    if [[ -f "$banc/compose.yml" ]]; then base down --volumes; fi
    sudo rm -rf "${cache:?}"
    rm -rf "${banc:?}"
    ;;
*) sed -n '2,5p' "${BASH_SOURCE[0]}" >&2; exit 2 ;;
esac
