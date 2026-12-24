#!/usr/bin/env bash
# Éprouve sousoutoon.service.template sans rien installer : les propriétés du
# gabarit sont passées une à une à systemd-run, sous un autre nom d'unité et un
# autre cache, et unite-dedans.sh regarde et convertit de l'intérieur. Sur le serveur,
# avec ses vrais réglages.
#   unite.sh <film SDR avec sous-titres texte> <film HDR>     (sous /mnt/nas-antenne)
set -Eeuo pipefail
sdr=${1:?film SDR} hdr=${2:?film HDR}
ici=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
source "$ici/../reglages.sh"
nom=sousoutoon-essai
# Dans le dossier personnel, que l'unité cache : c'est ce qu'on éprouve.
banc=$(mktemp -d "$HOME/sousoutoon-unite.XXXXXX")
# Ce que lit « rend » : tout est au banc, sauf la clé Jellyfin, la source du NAS et le jeu voisin.
racine=$banc config=$banc/config cache=/var/cache/$nom port=8402 port_bd=15433 domaine=essai.invalid
fin() {
    sudo systemctl stop "$nom" "$nom-arret" 2>/dev/null || true
    # Le cache d'essai appartient à /var/cache : on l'efface comme on l'a créé,
    # par une unité passagère.
    sudo systemd-run --quiet --wait --collect rm -rf "$cache"
    rm -rf "$banc"
}
trap fin EXIT

mkdir -p "$banc/current/bin" "$banc/shared/sauvegardes" "$banc/config"
cp "$ici/unite-dedans.sh" "$banc/current/"
echo factice >"$banc/config/postgres.mdp"
echo factice >"$banc/shared/sauvegardes/essai.dump"
echo "SOUSOUTOON_ADMIN=essai" >"$banc/config/service.env"

mapfile -t options < <(rend "$ici/../sousoutoon.service.template" |
    sed -n '/^\[Service\]/,/^\[Install\]/p' | grep -E '^[A-Z]' | grep -vE '^(ExecStart|Restart[A-Za-z]*)=' |
    sed "s/^/--property=/")
lance() { # <unité> <arguments de systemd-run…> -- <commande…>
    local unite=$1; shift
    # %d n'est pas développé dans une unité passagère : on écrit le chemin.
    sudo systemd-run --quiet --collect --unit="$unite" "${options[@]//%d//run/credentials/$unite.service}" "$@"
}

lance "$nom" --wait --pipe --setenv=sdr="$sdr" --setenv=hdr="$hdr" -- /usr/bin/bash "$banc/current/unite-dedans.sh"

morts() {
    if [[ -z "$1" ]]; then echo "RATÉ  aucun ffmpeg n'était parti"; exit 1; fi
    if ps -o pid,stat,comm -p "$1"; then echo "RATÉ  un ffmpeg survit"; exit 1; fi
    echo "bien  les ffmpeg ($1) sont morts"
}

echo "== Arrêt : un ffmpeg en cours et un autre suspendu"
lance "$nom-arret" --setenv=sdr="$sdr" --setenv=hdr="$hdr" -- /usr/bin/bash "$banc/current/unite-dedans.sh" arret
sleep 3
groupe=/sys/fs/cgroup$(systemctl show "$nom-arret" -p ControlGroup --value)/cgroup.procs
pids=$(pgrep -x ffmpeg | grep -Fxf "$groupe" | paste -sd,)
ps -o pid,stat,comm -p "$pids"
debut=$EPOCHREALTIME
sudo systemctl stop "$nom-arret"
echo "arrêté en $(bc <<<"$EPOCHREALTIME - $debut") s"
morts "$pids"

echo "== Trap : le processus principal meurt seul (sortie 101), ses ffmpeg avec lui"
lance "$nom-arret" --setenv=sdr="$sdr" --setenv=hdr="$hdr" -- /usr/bin/bash "$banc/current/unite-dedans.sh" trap
sleep 3
pids=$(pgrep -x ffmpeg | grep -Fxf "$groupe" | paste -sd,)
echo "ffmpeg avant : $pids"
sleep 4
morts "$pids"
