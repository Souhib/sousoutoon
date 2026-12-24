#!/usr/bin/env bash
# shellcheck disable=SC2029
# Déploie sousoutoon+ depuis son poste, réglé par deploy/local.env. La construction se fait
# sur le serveur : l'exécutable Blood est natif (Linux x86-64).
#   deploy/deploy.sh                  # construit, installe, contrôle
#   deploy/deploy.sh --proxy          # la première fois : DNS et site Caddy
#   deploy/deploy.sh --rollback [id]  # release précédente, ou celle nommée
#   deploy/deploy.sh --pendant-partie # construit même si quelqu'un joue, à l'étroit ;
#                                     # la porte TLS, elle, attend toujours la fin
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
reglage() {
    local v=${!1:-}
    if [[ -z "$v" && -f deploy/local.env ]]; then v=$(sed -n "s/^$1=//p" deploy/local.env | tail -n 1); fi
    if [[ -z "$v" ]]; then echo "Réglage absent : $1, à poser dans deploy/local.env (modèle : deploy/local.env.example)." >&2; exit 1; fi
    printf '%s\n' "$v"
}
hote=$(reglage DEPLOY_HOST)
racine=$(reglage DEPLOY_ROOT)
domaine=$(reglage SOUSOUTOON_DOMAINE)
proxy=false retour=false retour_id='' pendant_partie=false
while (($#)); do
    case "$1" in
        --proxy) proxy=true ;;
        --pendant-partie) pendant_partie=true ;;
        --rollback)
            retour=true
            if [[ $# -gt 1 && "$2" != --* ]]; then retour_id=$2; shift; fi ;;
        *) echo "Option inconnue : $1" >&2; exit 2 ;;
    esac
    shift
done
if [[ -n "$retour_id" && ! "$retour_id" =~ ^[0-9]{8}T[0-9]{6}Z-[0-9a-f]+$ ]]; then
    echo "Identifiant de release inattendu : $retour_id" >&2; exit 2
fi

# Résolution forcée : un « nom inconnu » peut rester une demi-heure dans le cache d'un DNS.
controle() {
    if ! ssh "$hote" "test -f /etc/caddy/sousoutoon.caddy"; then
        echo "Site Caddy absent : lancer deploy/deploy.sh --proxy."; return
    fi
    local chemin
    for chemin in /api/health /; do
        ssh "$hote" "curl -fsS -m 15 -o /dev/null --resolve '$domaine:443:'\$(tailscale ip -4) 'https://$domaine$chemin'"
    done
    echo "https://$domaine répond."
}

if $retour; then
    # Le script local, par l'entrée standard : il marche vers toute release.
    ssh "$hote" "bash -s -- --rollback '$racine' '$retour_id'" <deploy/install-release.sh
    controle
    exit 0
fi

if [[ -n "$(git status --porcelain)" ]]; then
    git status --short >&2; echo "Commiter d'abord." >&2; exit 1
fi
# Les réglages du serveur se vérifient avant de construire ; le script y arrive par l'entrée standard.
partie=$({ cat deploy/reglages.sh; echo verifie_reglages; if $proxy; then echo verifie_porte; fi
    echo 'if partie_en_cours; then echo oui; fi'; } | ssh "$hote" bash -s)
if ! $pendant_partie && [[ "$partie" == oui ]]; then
    echo "Une partie est en cours : attendre la fin, ou --pendant-partie." >&2; exit 1
fi

id="$(date -u +%Y%m%dT%H%M%SZ)-$(git rev-parse --short HEAD)"
chantier=$racine/chantiers/$id release=$racine/releases/$id
echo "==> $id : envoi du dépôt et construction sur $hote"
ssh "$hote" "mkdir -p '$chantier' '$racine/releases' '$racine/shared'"
trap 'ssh "$hote" "rm -rf \"$chantier\"" || true' EXIT
# git archive : seulement ce qui est commité, donc jamais un .env oublié là.
git archive HEAD | ssh "$hote" "tar -x -C '$chantier'"
ssh "$hote" "bash '$chantier/deploy/construire.sh' '$release' '$id'"
ssh "$hote" "bash '$release/deploy/install-release.sh' '$release' '$racine' '$domaine'"
if $proxy; then ssh "$hote" "flock -n '$racine/shared/deploy.lock' bash '$release/deploy/install-proxy.sh' '$release' '$racine' '$domaine' --dns"; fi
controle
echo "Déployé : $id"
