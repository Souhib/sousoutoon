#!/usr/bin/env python3
"""Sentinelle de sousoutoon+ : un passage toutes les 5 minutes.

Regarde l'application (/api/status) et ce qu'elle ne peut pas voir d'elle-même :
ses relances, ses fils figés, le montage du NAS, le disque, l'âge de la dernière
sauvegarde, la porte TLS partagée. Chaque changement est écrit dans le journal, et sur Discord si
DISCORD_WEBHOOK_URL est dans ~/.config/sousoutoon/alertes.env (0600).

    sentinelle.py <racine> [--essai]     --essai : affiche, n'envoie ni n'écrit
"""

import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

PORT = os.environ.get("SOUSOUTOON_PORT", "8350")
DOMAINE = os.environ["SOUSOUTOON_DOMAINE"]  # posé par l'unité systemd
UNITE = "sousoutoon.service"
GROUPE = Path("/sys/fs/cgroup/system.slice") / UNITE / "cgroup.procs"
NAS = "/mnt/nas-antenne"
CADDYFILE = Path("/etc/caddy/Caddyfile")
SITE = Path("/etc/caddy/sousoutoon.caddy")
CONFIG = Path.home() / ".config/sousoutoon"
ETAT = Path.home() / ".local/state/sousoutoon/sentinelle.json"
RAPPEL = 6 * 3600


def reglage(fichier: str, nom: str) -> str:
    """Une ligne NOM=valeur d'un fichier de réglages ; vide si elle manque."""
    try:
        lignes = (CONFIG / fichier).read_text().splitlines()
    except OSError:
        return ""
    return next((ligne.split("=", 1)[1].strip().strip("\"'") for ligne in lignes if ligne.startswith(nom + "=")), "")


def application() -> dict[str, str]:
    for essai in range(2):
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/api/status", timeout=10) as r:
                return {p["key"]: p["message"] for p in json.load(r).get("problems", [])}
        except (OSError, ValueError, KeyError, TypeError):
            if essai == 0:
                time.sleep(15)  # un redémarrage est peut-être en cours
    return {"injoignable": f"/api/status ne répond pas : `systemctl status {UNITE}` sur le serveur."}


def relances() -> int:
    r = subprocess.run(["systemctl", "show", UNITE, "-p", "NRestarts", "--value"], capture_output=True, text=True, timeout=10)
    return int(r.stdout.strip() or 0)


def en_attente_disque() -> set[str]:
    """Fils du service en état D, nommés par pid/tid/date de naissance (un tid se réemploie)."""
    trouves = set()
    try:
        pids = GROUPE.read_text().split()
    except OSError:
        return trouves
    for pid in pids:
        for stat in Path("/proc", pid, "task").glob("[0-9]*/stat"):
            try:
                champs = stat.read_text().rpartition(")")[2].split()
            except OSError:
                continue
            if champs[0] == "D":
                trouves.add(f"{pid}/{stat.parts[4]}/{champs[19]}")
    return trouves


def machine() -> dict[str, str]:
    problemes = {}
    # Le nom dans la table des montages, sans jamais interroger le NAS.
    if not any(ligne.split()[1] == NAS for ligne in Path("/proc/mounts").read_text().splitlines()):
        problemes["nas"] = f"{NAS} n'est pas monté : NAS éteint ? Le montage est redemandé toutes les 5 min."
    libre = shutil.disk_usage("/var/cache").free / 2**30
    if libre < 20:
        problemes["disque"] = f"Plus que {libre:.0f} Gio libres sur le disque du serveur."
    return problemes


def sauvegarde(racine: Path) -> dict[str, str]:
    dates = [f.stat().st_mtime for f in (racine / "shared/sauvegardes").glob("*.dump")]
    heures = (time.time() - max(dates)) / 3600 if dates else None
    if heures is not None and heures < 36:
        return {}
    return {"sauvegarde": "Aucune sauvegarde de la base." if heures is None else f"Dernière sauvegarde de la base il y a {heures:.0f} h."}


def porte(application_joignable: bool) -> dict[str, str]:
    """Le Caddyfile est partagé : quand un autre site le recopie, notre import part s'il n'est pas dans sa copie."""
    if not SITE.exists():
        return {}  # deploy.sh --proxy n'est pas encore passé
    problemes = {}
    if not CADDYFILE.is_file() or f"import {SITE}" not in CADDYFILE.read_text().splitlines():
        problemes["import"] = (
            f"« import {SITE} » n'est plus dans {CADDYFILE} : il a été récrit sans elle. "
            "`deploy/deploy.sh --proxy` la remet ; l'ajouter à la source de ce fichier (deploy/README.md)."
        )
    try:
        adresse = subprocess.run(["tailscale", "ip", "-4"], capture_output=True, text=True, timeout=10).stdout.strip()
        reponse = ["-o", "/dev/null", "-w", "%{http_code}", "--resolve", f"{DOMAINE}:443:{adresse}", f"https://{DOMAINE}/api/health"]
        code = subprocess.run(["curl", "-sS", "-m", "15", *reponse], capture_output=True, text=True, timeout=20).stdout
    except (OSError, subprocess.TimeoutExpired):
        code = "000"
    # 503, c'est l'application qui parle, et elle dit pourquoi dans /api/status.
    if code == "000" or (application_joignable and code not in ("200", "503")):
        problemes["porte"] = f"https://{DOMAINE} ne répond pas (code {code}) : `journalctl -u {reglage('deploiement.env', 'SERVICE_CADDY')} -n 50` sur le serveur."
    return problemes


def envoie(texte: str) -> bool:
    adresse = reglage("alertes.env", "DISCORD_WEBHOOK_URL")
    if not adresse.startswith("https://discord.com/api/webhooks/"):
        return True  # pas de webhook : le journal suffit
    corps = json.dumps({"content": texte[:1900], "allowed_mentions": {"parse": []}}).encode()
    requete = urllib.request.Request(adresse, corps, {"Content-Type": "application/json", "User-Agent": "sousoutoon-sentinelle/1"})
    try:
        with urllib.request.urlopen(requete, timeout=15):
            return True
    except OSError as e:
        print("Discord :", type(e).__name__)  # jamais l'adresse
        return False


def main() -> None:
    racine, essai = Path(sys.argv[1]), "--essai" in sys.argv
    try:
        avant = json.loads(ETAT.read_text())
    except (OSError, ValueError):
        avant = {}
    maintenant, problemes = time.time(), application() | machine() | sauvegarde(racine)

    problemes |= porte("injoignable" not in problemes)
    n = relances()
    if n - avant.get("relances", n) >= 3:
        problemes["relances"] = f"{n - avant['relances']} relances en 5 min : `journalctl -u {UNITE} -n 50`."
    # Figé = déjà en attente au passage d'avant, même fil. Une attente disque
    # normale dure des millisecondes.
    attente = en_attente_disque()
    figes = attente & set(avant.get("attente", []))
    if figes:
        problemes["figes"] = f"{len(figes)} fils du service figés depuis plus de 5 min (NAS ?) : `journalctl -k -g 'nfs|hung' -n 20`."

    connus = avant.get("problemes", {})
    lignes = []
    for cle, message in problemes.items():
        if cle not in connus:
            lignes.append(f"**Panne** : {message}")
        elif maintenant - connus[cle] > RAPPEL:
            lignes.append(f"**Toujours en panne** : {message}")
    lignes += [f"**Rétabli** : {cle}" for cle in connus if cle not in problemes]
    print("\n".join(lignes) or f"Rien de neuf ({len(problemes)} problème(s) en cours).")
    if essai:
        return
    # Un envoi raté est retenté au passage suivant : les problèmes connus
    # n'avancent que si Discord a accepté le message.
    if not lignes or envoie("sousoutoon+\n" + "\n".join(lignes)):
        connus = {c: connus[c] if maintenant - connus.get(c, 0) <= RAPPEL else maintenant for c in problemes}
    ETAT.parent.mkdir(parents=True, exist_ok=True)
    provisoire = ETAT.with_suffix(".tmp")
    provisoire.write_text(json.dumps({"problemes": connus, "relances": n, "attente": sorted(attente)}))
    provisoire.replace(ETAT)


main()
