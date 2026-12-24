#!/usr/bin/env bash
# Sur le serveur, avec le compte de service (jamais root).
#   install-release.sh <release> <racine> <domaine>
#   bash -s -- --rollback <racine> [<id>] < install-release.sh
# Bascule, redémarre, contrôle ; au moindre échec, l'état d'avant revient. Une
# liaison coupée n'arrête rien : la suite est dans <racine>/shared/deploiement.log.
set -Eeuo pipefail
port=${SOUSOUTOON_PORT:-8350} port_bd=${SOUSOUTOON_PORT_BD:-15433}
unite=sousoutoon.service
unites=(sousoutoon.service sousoutoon-sauvegarde.service sousoutoon-sauvegarde.timer
    sousoutoon-sentinelle.service sousoutoon-sentinelle.timer)
config=${SOUSOUTOON_CONFIG:-$HOME/.config/sousoutoon}
systeme=${SOUSOUTOON_SYSTEMD:-/etc/systemd/system}
montage='mnt-nas\x2dantenne.mount'
cache=/var/cache/sousoutoon
racine='' ancienne='' copie=''

meurt() { echo "$*" >&2; exit 1; }
# Le poste peut s'endormir ou couper en pleine bascule : écrire dans un tube fermé
# tuerait le script entre deux états. tee -p, lui, continue sans lecteur.
journal() {
    mkdir -p "$racine/shared"
    trap '' HUP PIPE
    exec > >(exec tee -p -a "$racine/shared/deploiement.log") 2>&1
    echo "== $(date -u +%FT%TZ) $*"
}
verrou() {
    exec 9>>"$racine/shared/deploy.lock"
    flock -n 9 || meurt "Un autre déploiement est en cours."
}
# Sans effet si elle tourne déjà avec ce compose.yml. Le délai : une base qui
# redémarre en boucle ne doit pas retenir le retour arrière.
base() { SOUSOUTOON_CONFIG=$config SOUSOUTOON_PORT_BD=$port_bd docker compose -f "$1/deploy/compose.yml" up -d --wait --wait-timeout 120; }
relie() { ln -sfn "$2" "$racine/$1.suivant"; mv -Tf "$racine/$1.suivant" "$racine/$1"; }
# La toute première fois, le catalogue entier se charge avant que la grille existe.
sain() {
    local attente=60
    if [[ -z "$ancienne" ]]; then attente=600; echo "Première mise en service : le catalogue se charge, quelques minutes."; fi
    for ((; attente > 0; attente--)); do
        if curl -fsS -m 2 "http://127.0.0.1:$port/api/health" >/dev/null 2>&1; then return 0; fi
        sleep 1
    done
    return 1
}
garde_unites() {
    copie=$racine/shared/backups/unites/$(basename "${ancienne:-aucune}")
    rm -rf "$copie"; mkdir -p "$copie"
    local u
    for u in "${unites[@]}"; do if [[ -f $systeme/$u ]]; then cp "$systeme/$u" "$copie/"; fi; done
}
remet_unites() {
    local u
    for u in "${unites[@]}"; do
        if [[ -f $copie/$u ]]; then
            sudo install -m 644 "$copie/$u" "$systeme/$u"
        elif [[ -e $systeme/$u ]]; then
            sudo systemctl disable --now "$u"; sudo rm -f "$systeme/$u"
        fi
    done
    sudo systemctl daemon-reload
}
# Le montage du NAS vit à part des autres unités : ni redémarré, ni défait par
# un retour arrière. Déjà monté, il le reste ; des options nouvelles attendent le
# prochain démarrage de la machine. C'est le service qui le demande (Wants=).
installe_montage() {
    if cmp -s "$1" "$systeme/$montage"; then return; fi
    sudo install -m 644 "$1" "$systeme/$montage"
    if grep -q ' /mnt/nas-antenne ' /proc/mounts; then echo "Unité de montage posée ; le NAS, déjà monté, n'est pas touché."; fi
}
# Les morceaux au nom haché s'accumulent, 30 jours après leur dernier service :
# une page ouverte avant le déploiement les demande encore après.
depose_morceaux() {
    mkdir -p "$racine/shared/web/assets"
    local r
    for r in "$@"; do
        if [[ -n "$r" && -d "$r/web/assets" ]]; then cp -R "$r/web/assets/." "$racine/shared/web/assets/"; fi
    done
    find "$racine/shared/web/assets" -type f -mtime +30 -delete
}
annule() {
    trap - ERR; set +e
    local dernier
    dernier=$(journalctl -u "$unite" --since -5min -n 20 --no-pager -o cat 2>&1)
    # Remettre d'abord, parler ensuite.
    remet_unites
    if [[ -n "$ancienne" ]]; then
        relie current "$ancienne"
        base "$ancienne"
        sudo systemctl restart "$unite"
    else
        rm -f "$racine/current"
    fi
    printf '%s\n' "$dernier" "Échec : retour à l'état d'avant (${ancienne:-aucune release})." >&2
    if [[ -n "$ancienne" ]]; then
        if sain; then echo "La release d'avant répond." >&2; else echo "Elle ne répond pas non plus : journalctl -u $unite" >&2; fi
    fi
    exit 1
}

installe() {
    local release=$1 domaine=$2 rendu=$racine/shared/unites u
    [[ "$release" == "$racine"/releases/* && -x "$release/bin/sousoutoon" && -f "$release/web/index.html" ]] || meurt "Release incomplète."
    [[ "$domaine" =~ ^[a-z0-9.-]+$ ]] || meurt "Domaine inattendu : $domaine"
    # Lus ici et pas en tête : un retour arrière, lancé par bash -s, n'a rien à côté de lui et n'en a pas besoin.
    source "$release/deploy/reglages.sh"
    verifie_reglages
    verrou
    chmod 700 "$config"; chmod 600 "$config/service.env"
    if [[ ! -f "$config/postgres.mdp" ]]; then (umask 077; openssl rand -hex 24 >"$config/postgres.mdp"); fi
    mkdir -p "$racine/shared/sauvegardes" "$racine/shared/backups/unites"
    chmod 700 "$racine/shared/sauvegardes"
    ancienne=$(readlink "$racine/current" 2>/dev/null || true)

    # Un binaire seul ne défait pas une migration : c'est cette copie qui rend
    # le retour arrière possible. Elle se prend sur la base d'avant, telle
    # qu'elle était : le nouveau compose.yml attend que tout sache se défaire.
    if [[ -n "$ancienne" ]]; then
        base "$ancienne"
        bash "$release/deploy/sauvegarde.sh" "$racine" avant-deploiement
    fi

    rm -rf "$rendu"; mkdir -p "$rendu"
    for u in "${unites[@]}"; do rend "$release/deploy/$u.template" >"$rendu/$u"; done
    rend "$release/deploy/mnt-nas-antenne.mount.template" >"$rendu/$montage"
    garde_unites
    trap annule ERR
    base "$release"
    depose_morceaux "$ancienne" "$release"
    relie current "$release"
    # verify rend 0 même devant une option qu'il ignore : toute remarque sur
    # nos fichiers est donc un refus.
    systemd-analyze verify "$rendu"/*.service "$rendu"/*.timer "$rendu/$montage" >"$rendu/verify.log" 2>&1 || true
    if grep -F "$rendu/" "$rendu/verify.log" >&2; then false; fi
    installe_montage "$rendu/$montage"
    for u in "${unites[@]}"; do sudo install -m 644 "$rendu/$u" "$systeme/$u"; done
    sudo systemctl daemon-reload
    sudo systemctl enable "$unite" sousoutoon-sauvegarde.timer sousoutoon-sentinelle.timer
    sudo systemctl restart "$unite"
    sain
    sudo systemctl restart sousoutoon-sauvegarde.timer sousoutoon-sentinelle.timer
    # La première fois, une sauvegarde tout de suite : elle prouve l'unité.
    if [[ -z "$ancienne" ]]; then sudo systemctl start sousoutoon-sauvegarde.service; fi
    trap - ERR
    if [[ -n "$ancienne" && "$ancienne" != "$release" ]]; then relie previous "$ancienne"; fi

    # Cinq releases gardées, plus current et previous.
    local garde id
    garde=" $(basename "$release") $(basename "$(readlink "$racine/previous" 2>/dev/null || echo -)") "
    find "$racine/releases" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | LC_ALL=C sort -r | tail -n +6 | while read -r id; do
        if [[ "$garde" != *" $id "* ]]; then rm -rf "${racine:?}/releases/$id" "$racine/shared/backups/unites/$id"; fi
    done
    echo "Sain sur 127.0.0.1:$port ($(basename "$release"))."
}

retour() {
    local cible unite_cible
    verrou
    ancienne=$(readlink "$racine/current") || meurt "Aucune release courante."
    if [[ -n "${1:-}" ]]; then cible=$racine/releases/$1; else cible=$(readlink "$racine/previous") || meurt "Pas de release précédente."; fi
    [[ -x "$cible/bin/sousoutoon" && "$cible" != "$ancienne" ]] || meurt "Release absente, incomplète ou déjà en service : $cible"
    garde_unites
    trap annule ERR
    depose_morceaux "$ancienne" "$cible"
    relie current "$cible"
    unite_cible=$racine/shared/backups/unites/$(basename "$cible")/$unite
    if [[ -f "$unite_cible" ]]; then sudo install -m 644 "$unite_cible" "$systeme/$unite"; sudo systemctl daemon-reload; fi
    sudo systemctl restart "$unite"
    sain
    trap - ERR
    relie previous "$ancienne"
    echo "Revenu à $(basename "$cible"). La base n'a pas bougé : si le schéma a changé, deploy/restauration.sh avec la sauvegarde « avant-deploiement »."
}

principal() {
    # Lancé par bash -s, le script arrive sur l'entrée standard : rien de ce
    # qu'il exécute ne doit en consommer la suite.
    exec </dev/null
    racine=${2:?racine}
    journal "install-release.sh $*"
    if [[ "$1" == --rollback ]]; then retour "${3:-}"; else installe "$1" "${3:?domaine}"; fi
}
principal "$@"
