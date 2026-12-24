#!/usr/bin/env bash
# Ajoute le site à la porte TLS, un Caddy partagé avec d'autres sites (SERVICE_CADDY),
# sans la redémarrer. Valide tout avant d'écrire, recharge par SIGUSR1, contrôle le
# site ET les voisins, restaure au moindre échec. Recharger ferme toutes les liaisons
# WebSocket, donc coupe la manette de qui joue : jamais pendant une partie.
#   install-proxy.sh <release> <racine> <domaine> [--dns | --essai]
#   --dns    crée d'abord les enregistrements du domaine, s'ils manquent
#   --essai  s'arrête une fois la configuration écrite et validée, à côté
# Comme install-release.sh, continue si la liaison se coupe, et écrit dans
# <racine>/shared/deploiement.log.
set -Eeuo pipefail
release=${1:?} racine=${2:?} domaine=${3:?}
port=${SOUSOUTOON_PORT:-8350}
principal=/etc/caddy/Caddyfile site=/etc/caddy/sousoutoon.caddy
source "$release/deploy/reglages.sh"
verifie_porte
service=$SERVICE_CADDY
read -ra voisins <<<"$VOISINS"
relance="bash $racine/current/deploy/install-proxy.sh $racine/current $racine $domaine"

mkdir -p "$racine/shared/backups"
trap '' HUP PIPE
exec > >(exec tee -p -a "$racine/shared/deploiement.log") 2>&1
echo "== $(date -u +%FT%TZ) install-proxy.sh $*"

valide() { /usr/local/bin/caddy validate --config "$1" --adapter caddyfile --envfile "$ENV_CADDY" >"$copie/validation.log" 2>&1; }
repond() { curl -m 3 -fsS -o /dev/null --resolve "$domaine:443:$tail4" "https://$domaine/api/health" 2>/dev/null; }
voisins_repondent() { local v; for v in "${voisins[@]}"; do curl -m 10 -fsS -o /dev/null "$v" || { echo "$v ne répond pas." >&2; return 1; }; done; }
# Sans réponse claire du service de jeu, on ne sait pas : c'est non.
personne_ne_joue() {
    local rendu=0
    partie_en_cours || rendu=$?
    case $rendu in
        0) echo "Une partie est en cours." >&2; return 1 ;;
        2) echo "Le service de jeu ne dit pas si une partie est en cours." >&2; return 1 ;;
    esac
}

pid=$(systemctl show "$service" -p MainPID --value)
[[ "$pid" =~ ^[1-9][0-9]*$ ]] || { echo "$service ne tourne pas." >&2; exit 1; }
voisins_repondent || { echo "Rien changé." >&2; exit 1; }
tail4=$(tailscale ip -4) tail6=$(tailscale ip -6)
if [[ "${4:-}" == --dns ]]; then python3 -I "$release/deploy/configure-dns.py" "$ENV_CADDY" "$domaine" "$tail4" "$tail6" --apply; fi
copie=$racine/shared/backups/caddy-$(date -u +%Y%m%dT%H%M%SZ)
mkdir -m 700 "$copie"
cp "$principal" "$copie/Caddyfile"
if [[ -f $site ]]; then cp "$site" "$copie/sousoutoon.caddy"; fi

python3 -I - "$release/deploy" "$domaine" "$tail4" "$tail6" "$port" "$racine" "$principal" "$site" "$copie" "$service" <<'PY'
import ipaddress, re, sys
from pathlib import Path

gabarits, domaine, tail4, tail6, port, racine, principal, site, copie, service = sys.argv[1:]
if not re.fullmatch(r"[a-z0-9-]+\.[a-z0-9-]+\.[a-z]+", domaine):
    raise SystemExit("domaine inattendu")
for valeur, reseau in ((tail4, "100.64.0.0/10"), (tail6, "fd7a:115c:a1e0::/48")):
    if ipaddress.ip_address(valeur) not in ipaddress.ip_network(reseau):
        raise SystemExit("adresse hors du tailnet")
corps = Path(gabarits, "caddy-corps.template").read_text().rstrip("\n").splitlines()
texte = Path(gabarits, "caddy-site.template").read_text()
texte = texte.replace("@CORPS@", "\n".join("\t" + l if l else "" for l in corps))
for cle, valeur in {"@DOMAIN@": domaine, "@TAIL4@": tail4, "@TAIL6@": tail6, "@PORT@": port,
                    "@CACHE@": "/var/cache/sousoutoon", "@ROOT@": racine, "@SERVICE_CADDY@": service}.items():
    texte = texte.replace(cle, valeur)
candidat = Path(copie, "sousoutoon.caddy.candidat")
candidat.write_text(texte)
ligne = "import " + site
general = Path(principal).read_text()
if "import /etc/caddy/*.caddy" in general:
    raise SystemExit("import générique dans le Caddyfile : à revoir à la main")
if ligne not in general.splitlines():
    general = general.rstrip("\n") + "\n\n" + ligne + "\n"
Path(copie, "Caddyfile.candidat").write_text(general)
Path(copie, "Caddyfile.essai").write_text(general.replace(ligne, f"import {candidat}"))
PY
valide "$copie/Caddyfile.essai" || { tail -n 20 "$copie/validation.log" >&2; exit 1; }
if [[ "${4:-}" == --essai ]]; then echo "Configuration valide, rien installé : $copie"; exit 0; fi
if cmp -s "$copie/sousoutoon.caddy.candidat" "$site" && cmp -s "$copie/Caddyfile.candidat" "$principal" && repond; then
    echo "https://$domaine répond ; la porte a déjà cette configuration, elle n'est pas rechargée."; exit 0
fi
personne_ne_joue || { echo "Rien changé. Plus tard, sur le serveur : $relance" >&2; exit 1; }

# Quelqu'un d'autre a pu modifier la porte pendant ce temps.
cmp "$principal" "$copie/Caddyfile"
if [[ -f $copie/sousoutoon.caddy ]]; then cmp "$site" "$copie/sousoutoon.caddy"; else [[ ! -e $site ]]; fi

rechargee=false
restaure() {
    trap - ERR; set +e
    sudo install -m 644 "$copie/Caddyfile" "$principal"
    if [[ -f $copie/sousoutoon.caddy ]]; then sudo install -m 644 "$copie/sousoutoon.caddy" "$site"; else sudo rm -f "$site"; fi
    if ! $rechargee; then
        echo "Fichiers remis comme avant ($copie), porte jamais rechargée. Plus tard, sur le serveur : $relance" >&2
    elif personne_ne_joue || ! voisins_repondent; then
        sudo kill -USR1 "$(systemctl show "$service" -p MainPID --value)"
        echo "Porte TLS remise comme avant ($copie)." >&2
    else
        echo "Fichiers remis comme avant ($copie) ; les voisins répondent, la porte les relira à son prochain rechargement." >&2
    fi
    exit 1
}
trap restaure ERR
sudo install -m 644 "$copie/sousoutoon.caddy.candidat" "$site"
sudo install -m 644 "$copie/Caddyfile.candidat" "$principal"
valide "$principal"
personne_ne_joue
rechargee=true
sudo kill -USR1 "$pid"

# Le premier certificat peut prendre une minute ou deux (défi DNS).
sain=false
for _ in {1..90}; do
    if repond; then sain=true; break; fi
    sleep 2
done
[[ $sain == true ]]
[[ "$(systemctl show "$service" -p MainPID --value)" == "$pid" ]]
voisins_repondent
trap - ERR
echo "https://$domaine répond, les voisins aussi. Porte rechargée sans arrêt ; les WebSockets ouvertes ont été fermées."
