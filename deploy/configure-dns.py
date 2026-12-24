"""Crée les enregistrements A et AAAA d'un sous-domaine vers le tailnet, chez Cloudflare.

Lancé sur le serveur par install-proxy.sh, avec le jeton que la porte TLS a déjà :

    python3 configure-dns.py <fichier-env> <domaine> <ipv4-tailnet> <ipv6-tailnet> [--apply]

Sans --apply, affiche seulement ce qui serait fait. Un enregistrement existant
qui pointe ailleurs (ou passe par le proxy Cloudflare) arrête tout avant la
moindre modification. Le jeton n'est jamais affiché, ni dans les erreurs.
"""

import ipaddress
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

TAILNET = (ipaddress.ip_network("100.64.0.0/10"), ipaddress.ip_network("fd7a:115c:a1e0::/48"))


def main() -> None:
    env, domain, tail4, tail6, *options = sys.argv[1:]
    if options not in ([], ["--apply"]):
        raise ValueError("option attendue : --apply")
    zone = domain.partition(".")[2]
    if domain.count(".") != 2 or not all(domain.split(".")):
        raise ValueError("un sous-domaine simple attendu, comme tv.exemple.fr")
    for target, network in zip((tail4, tail6), TAILNET, strict=True):
        if ipaddress.ip_address(target) not in network:
            raise ValueError("la cible doit être une adresse du tailnet")
    token = next(
        line.split("=", 1)[1].strip().strip('"').strip("'")
        for line in Path(env).read_text().splitlines()
        if line.startswith("CF_API_TOKEN=")
    )

    def api(path: str, data: dict | None = None) -> list | dict:
        request = urllib.request.Request(
            "https://api.cloudflare.com/client/v4/" + path,
            data=json.dumps(data).encode() if data is not None else None,
            headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"},
        )
        with urllib.request.urlopen(request, timeout=30) as response:
            result = json.load(response)
        if not result.get("success"):
            raise RuntimeError("opération Cloudflare refusée")
        return result["result"]

    zones = api("zones?" + urllib.parse.urlencode({"name": zone}))
    if len(zones) != 1:
        raise RuntimeError("zone introuvable ou ambiguë")
    path = "zones/" + zones[0]["id"] + "/dns_records"
    records = api(path + "?" + urllib.parse.urlencode({"name": domain}))
    desired = {"A": tail4, "AAAA": tail6}
    if any(row["type"] == "CNAME" for row in records):
        raise RuntimeError("un CNAME existe déjà : rien n'a changé")
    for kind, target in desired.items():
        existing = [row for row in records if row["type"] == kind]
        if len(existing) > 1 or any(row["content"] != target or row["proxied"] for row in existing):
            raise RuntimeError("un enregistrement contradictoire existe : rien n'a changé")
    for kind, target in desired.items():
        if any(row["type"] == kind for row in records):
            print(kind, domain, "déjà en place")
        elif options:
            api(path, {"type": kind, "name": domain, "content": target, "ttl": 60, "proxied": False})
            print(kind, domain, "créé (direct vers le tailnet)")
        else:
            print(kind, domain, "serait créé (direct vers le tailnet)")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:  # noqa: BLE001 : on n'affiche ni requête, ni réponse, ni jeton
        print("Configuration DNS arrêtée :", type(error).__name__, error if isinstance(error, (ValueError, RuntimeError)) else "", file=sys.stderr)
        sys.exit(1)
