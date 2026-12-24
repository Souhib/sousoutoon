#!/usr/bin/env bash
# Joue install-release.sh, install-proxy.sh et la sentinelle pour de vrai, dans
# un dossier à part : sudo, systemctl, docker, journalctl, tailscale et curl y
# sont de faux programmes, qui notent ce qu'on leur demande. Rien n'est installé,
# aucun service ni aucune base ne bouge. Sur le serveur, sans argument.
set -Eeuo pipefail
ici=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
banc=$(mktemp -d "$(dirname "$(dirname "$ici")")/installation.XXXXXX")
porte=''
trap '[[ -z "$porte" ]] || kill "$porte" 2>/dev/null; rm -rf "$banc"' EXIT
racine=$banc/racine domaine=tv.exemple.fr
mkdir -p "$banc"/{faux,systeme,config,caddy,maison/.config} "$racine/releases"
echo "CLE=factice" >"$banc/config/jellyfin.apikey"
cat >"$banc/config/service.env" <<'F'
SOUSOUTOON_ADMIN=essai
SOUSOUTOON_BIBLIOTHEQUE_SERIES=0123456789abcdef0123456789abcde1
SOUSOUTOON_BIBLIOTHEQUE_ANIMES=0123456789abcdef0123456789abcde2
SOUSOUTOON_BIBLIOTHEQUE_DESSINS_ANIMES=0123456789abcdef0123456789abcde3
SOUSOUTOON_BIBLIOTHEQUE_FILMS=0123456789abcdef0123456789abcde4
SOUSOUTOON_DOSSIERS=/media/films=Films:/media/series=Videos/Les séries
F
cat >"$banc/config/deploiement.env" <<F
NAS_SOURCE=nas.exemple.fr:/volume/partage
SALLES=http://jeu.exemple.fr/salles
SERVICE_CADDY=caddy
ENV_CADDY=$banc/cloudflare.env
VOISINS="https://autre.exemple.fr/ https://encore.exemple.fr/"
F
echo "CF_API_TOKEN=0123456789012345678901234567890123456789" >"$banc/cloudflare.env"
export banc racine PATH="$banc/faux:$PATH" HOME="$banc/maison"
export SOUSOUTOON_SYSTEMD=$banc/systeme SOUSOUTOON_CONFIG=$banc/config
ordres=$banc/ordres

faux() { { echo '#!/usr/bin/env bash'; cat; } >"$banc/faux/$1"; chmod +x "$banc/faux/$1"; }
faux sudo <<<'exec "$@"'
faux sleep <<<':'
faux journalctl <<<'echo "le journal du service"'
faux tailscale <<<'if [[ $2 == -4 ]]; then echo 100.64.0.1; else echo fd7a:115c:a1e0::1; fi'
faux systemctl <<'F'
if [[ "$1" == show ]]; then
    if [[ "$*" == *NRestarts* ]]; then echo 0; else cat "$banc/porte.pid"; fi; exit
fi
echo "systemctl $*" >>"$banc/ordres"
if [[ "$*" == "restart sousoutoon.service" ]]; then
    rm -f "$banc/sain"; [[ -e "$racine/current/malade" ]] || touch "$banc/sain"
fi
F
faux docker <<'F'
case "$*" in
    compose*) echo "compose $(basename "$(dirname "$(dirname "$3")")")" >>"$banc/ordres"; [[ ! -e "$(dirname "$3")/casse" ]] ;;
    *pg_dump*) echo sauvegarde >>"$banc/ordres"; echo base ;;
esac
F
# Une réponse par ligne dans salles : la dernière se répète.
faux curl <<'F'
case "$*" in
    *jeu.exemple.fr/salles*)
        head -n 1 "$banc/salles"
        if (($(wc -l <"$banc/salles") > 1)); then tail -n +2 "$banc/salles" >"$banc/salles.suite"; mv "$banc/salles.suite" "$banc/salles"; fi ;;
    *127.0.0.1*) [[ -e "$banc/sain" ]] ;;
    *tv.exemple.fr*)
        code=000
        if [[ -e "$banc/ouvre" ]] && grep -q "^import $banc/caddy/sousoutoon.caddy$" "$banc/chargee" 2>/dev/null; then code=$(cat "$banc/ouvre"); fi
        [[ "$*" != *http_code* ]] || printf %s "$code"
        [[ "$code" == 200 || ( "$code" != 000 && "$*" != *-f* ) ]] ;;
esac
F

rate() { echo "RATÉ  $*"; echo "--- ordres"; cat "$ordres"; echo "--- sortie"; tail -n 30 "$banc/sortie" "$racine/shared/deploiement.log"; exit 1; }
bien() { echo "bien  $*"; }
release() { # <id> [<fichier à y poser>] : une release qui n'a de vrai que deploy/
    local r=$racine/releases/$1
    mkdir -p "$r/bin" "$r/web/assets"; cp -R "$ici" "$r/deploy"
    # Les scripts nomment /etc/caddy en dur ; l'essai n'y va jamais.
    sed -i "s|/etc/caddy|$banc/caddy|g" "$r/deploy/install-proxy.sh" "$r/deploy/sentinelle.py"
    printf '#!/bin/sh\n' >"$r/bin/sousoutoon"; chmod +x "$r/bin/sousoutoon"; echo "$1" >"$r/web/index.html"
    if [[ -n "${2:-}" ]]; then touch "$r/$2"; fi
}
installe() { : >"$ordres"; bash "$racine/releases/$1/deploy/install-release.sh" "$racine/releases/$1" "$racine" "$domaine" >"$banc/sortie" 2>&1; }
# La liaison ssh coupée : plus personne ne lit, dès la première ligne.
coupe() { local rendu; set +e; "$@" 2>&1 | true; rendu=${PIPESTATUS[0]}; set -e; return "$rendu"; }
en_service() { [[ "$(readlink "$racine/current")" == "$racine/releases/$1" ]] || rate "$2 : current est $(readlink "$racine/current")"; }
suite() { [[ "$(grep -v 'daemon-reload\|enable\|timer\|sauvegarde.service' "$ordres" | paste -sd' ')" == "$1" ]] || rate "$2 : attendu « $1 »"; }
relance='systemctl restart sousoutoon.service'

echo "== Release"
release A; release B; release C deploy/casse; release D malade; release E; release F malade
if installe A; then rate "une bibliothèque sans réglage est passée"; fi
[[ ! -e "$racine/current" && ! -s "$ordres" ]] || rate "réglage absent : quelque chose a bougé"
grep -q "SOUSOUTOON_BIBLIOTHEQUE_SPECTACLES" "$banc/sortie" || rate "réglage absent : pas nommé"
bien "réglage absent : nommé, et rien n'a bougé"
echo "SOUSOUTOON_BIBLIOTHEQUE_SPECTACLES=0123456789abcdef0123456789abcde5" >>"$banc/config/service.env"
installe A || rate "première installation"
if grep -E '@[A-Z_]+@' "$banc"/systeme/*; then rate "une unité garde un trou"; fi
grep -qx 'What=nas.exemple.fr:/volume/partage' "$banc"/systeme/mnt-nas* || rate "source du NAS"
en_service A "première installation"; suite "compose A $relance" "première installation"
bien "première installation"
installe B || rate "mise à jour"
en_service B "mise à jour"; suite "compose A sauvegarde compose B $relance" "mise à jour"
bien "la sauvegarde se prend sur la base d'avant, puis le nouveau compose.yml"
if installe C; then rate "un compose.yml cassé est passé"; fi
en_service B "compose cassé"; suite "compose B sauvegarde compose C compose B $relance" "compose cassé"
bien "nouveau compose.yml cassé : celui d'avant est relancé, la release d'avant répond"
if installe D; then rate "une release malade est passée"; fi
en_service B "release malade"; suite "compose B sauvegarde compose D $relance compose B $relance" "release malade"
[[ -e "$banc/sain" ]] || rate "release malade : l'ancienne n'a pas redémarré"
bien "release malade : l'état d'avant revient, base comprise"
: >"$ordres"
coupe bash "$racine/releases/E/deploy/install-release.sh" "$racine/releases/E" "$racine" "$domaine" || rate "liaison coupée : échec"
en_service E "liaison coupée"; [[ "$(readlink "$racine/previous")" == "$racine/releases/B" ]] || rate "liaison coupée : previous"
grep -q '^Sain sur' "$racine/shared/deploiement.log" || rate "liaison coupée : journal muet"
bien "liaison coupée : l'installation va au bout, et le journal la raconte"
if coupe bash "$racine/releases/F/deploy/install-release.sh" "$racine/releases/F" "$racine" "$domaine"; then rate "release malade, liaison coupée"; fi
en_service E "release malade, liaison coupée"; [[ -e "$banc/sain" ]] || rate "release malade, liaison coupée : l'ancienne n'a pas redémarré"
bien "liaison coupée et release malade : l'état d'avant revient quand même"
retour() { bash -s -- --rollback "$racine" <"$ici/install-release.sh"; }
coupe retour || rate "retour arrière, liaison coupée"
en_service B "retour arrière"
bien "retour arrière, liaison coupée"

echo "== Porte TLS"
libre='[{"numero":1,"ouverte":false}]' ouverte='[{"numero":1,"ouverte":false},{"numero":2,"ouverte": true}]'
printf ':8449 {\n\trespond 200\n}\n' | tee "$banc/caddy/Caddyfile" >"$banc/caddy.avant"
cp "$banc/caddy/Caddyfile" "$banc/chargee"
# La porte : elle relit son Caddyfile à chaque SIGUSR1, et le note.
"$BASH" -c 'trap "cp $banc/caddy/Caddyfile $banc/chargee; echo recharge >>$banc/ordres" USR1; echo $$ >"$banc/porte.pid"; while :; do /usr/bin/sleep 0.05; done' &
porte=$!
until [[ -s "$banc/porte.pid" ]]; do :; done
proxy() {
    rm -rf "$racine"/shared/backups/caddy-*; : >"$ordres"
    bash "$racine/releases/B/deploy/install-proxy.sh" "$racine/releases/B" "$racine" "$domaine" >"$banc/sortie" 2>&1
}
recharges() { /usr/bin/sleep 0.3; grep -c recharge "$ordres" || :; }
intacte() { cmp "$banc/caddy/Caddyfile" "$banc/caddy.avant" && [[ ! -e "$banc/caddy/sousoutoon.caddy" ]] || rate "$1 : la porte a gardé des traces"; }
echo 200 >"$banc/ouvre"

echo "$ouverte" >"$banc/salles"
if proxy; then rate "porte rechargée pendant une partie"; fi
intacte "partie en cours"; [[ "$(recharges)" == 0 ]] || rate "partie en cours : rechargée"
bien "partie en cours : rien changé"
printf '%s\n' "$libre" "$ouverte" >"$banc/salles"
if proxy; then rate "partie ouverte juste avant le rechargement"; fi
intacte "partie ouverte entre-temps"; [[ "$(recharges)" == 0 ]] || rate "partie ouverte entre-temps : rechargée"
bien "partie ouverte entre-temps : fichiers remis, porte jamais rechargée"
echo "$libre" >"$banc/salles"; rm "$banc/ouvre"
if proxy; then rate "site muet accepté"; fi
intacte "site muet"; [[ "$(recharges)" == 2 ]] || rate "site muet : $(recharges) rechargements au lieu de 2"
bien "site muet : porte remise comme avant"
echo 200 >"$banc/ouvre"
proxy || rate "porte libre"
[[ "$(recharges)" == 1 ]] || rate "porte libre : $(recharges) rechargements au lieu d'un"
[[ "$(grep -c "^import $banc/caddy/sousoutoon.caddy$" "$banc/caddy/Caddyfile")" == 1 ]] || rate "ligne d'import"
bien "personne ne joue : installée, un seul rechargement"
echo "$ouverte" >"$banc/salles"
proxy || rate "même configuration"
[[ "$(recharges)" == 0 ]] || rate "même configuration : rechargée"
bien "même configuration : pas rechargée, même demandée pendant une partie"

echo "== Sentinelle"
sentinelle() { SOUSOUTOON_PORT=8440 SOUSOUTOON_DOMAINE=$domaine python3 -I "$racine/current/deploy/sentinelle.py" "$racine" --essai >"$banc/sortie"; }
dit() { grep -q "$1" "$banc/sortie"; }
mkdir -p "$banc/api"; echo '{"problems":[]}' >"$banc/api/status"
python3 -I -m http.server 8440 --bind 127.0.0.1 --directory "$banc" >/dev/null 2>&1 &
serveur=$!
trap 'kill "$porte" "$serveur" 2>/dev/null; rm -rf "$banc"' EXIT
for _ in {1..100}; do if (: </dev/tcp/127.0.0.1/8440) 2>/dev/null; then break; fi; /usr/bin/sleep 0.05; done
sentinelle; if dit "import\|ne répond pas"; then rate "sentinelle : fausse alerte"; fi
bien "porte en ordre : silence"
echo 503 >"$banc/ouvre"; sentinelle; if dit "import\|ne répond pas"; then rate "sentinelle : 503 pris pour une panne de la porte"; fi
bien "503 de l'application : la porte n'y est pour rien"
echo 502 >"$banc/ouvre"; sentinelle; dit "ne répond pas (code 502)" || rate "sentinelle : 502 passé sous silence"
bien "502 alors que l'application répond : annoncé"
# Ce que fait un autre site qui recopie le Caddyfile sans nous : il l'écrase, et la porte repart.
echo 200 >"$banc/ouvre"; cp "$banc/caddy.avant" "$banc/caddy/Caddyfile"; cp "$banc/caddy.avant" "$banc/chargee"
sentinelle; if ! dit "import .* n'est plus dans" || ! dit "ne répond pas (code 000)"; then rate "sentinelle : import effacé passé sous silence"; fi
bien "import effacé par un autre site : annoncé"
rm "$banc/caddy/sousoutoon.caddy"; sentinelle; if dit "import\|ne répond pas"; then rate "sentinelle : alerte avant --proxy"; fi
bien "avant --proxy : silence"
echo "Tout va bien."
