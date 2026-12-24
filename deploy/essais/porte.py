#!/usr/bin/env python3
"""Éprouve caddy-corps.template avec un Caddy à soi et une application factice.

    python3 -I deploy/essais/porte.py        sur le serveur, ports 8400 et 8401 de la boucle locale

Rien d'installé : tout vit dans un dossier temporaire, effacé à la fin. Les requêtes partent d'une
prise brute, pour envoyer des chemins qu'aucun client poli n'enverrait.
"""

import http.server
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

PORTE, APPLI = 8400, 8401
SECRET = b"SECRET-A-NE-JAMAIS-SERVIR"
racine = Path(tempfile.mkdtemp(prefix="sousoutoon-porte-"))
cache, site = racine / "cache", racine / "site"
GROS = os.urandom(1 << 20) * 10
rates = 0
appli: http.server.ThreadingHTTPServer


def pose(chemin: Path, contenu: bytes) -> None:
    chemin.parent.mkdir(parents=True, exist_ok=True)
    chemin.write_bytes(contenu)


# Ce que l'application factice accorde, par nom demandé. La moitié du bas, ce sont des réponses
# qu'une application trompée pourrait donner.
ACCORDE = {
    "0.mp4": "flux/passe1/0.mp4", "1.ts": "flux/passe1/1.ts", "st-3.vtt": "prep/item1/st-3.vtt",
    "barre.ts": "/flux/passe1/1.ts", "efface.ts": "flux/passe1/efface.ts",
    "a.mp4": "flux/../secret.mp4", "b.mp4": "../dehors.mp4", "c.mp4": "/etc/passwd",
    "d.mp4": "flux/%2e%2e/secret.mp4", "e.mp4": "secret.mp4", "f.mp4": "images/film.mp4",
    "g.mp4": "flux/passe1/journal.txt", "h.mp4": "flux/passe1", "i.mp4": "flux/passe1/.cache.mp4",
    "j.mp4": "flux/passe1/0.mp4?x=1", "k.mp4": str(racine / "dehors.mp4"), "l.mp4": "flux//passe1/0.mp4",
    "m.mp4": "", "n.mp4": "flux/passe1/lien/../../../secret.mp4", "o.mp4": "flux\\..\\secret.mp4",
}


class Appli(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *_: object) -> None: ...

    def rend(self, code: int, corps: bytes = b"", **entetes: str) -> None:
        self.send_response(code)
        for nom, valeur in entetes.items():
            self.send_header(nom.replace("_", "-"), valeur)
        if code != 204:
            self.send_header("Content-Length", str(len(corps)))
        self.end_headers()
        self.wfile.write(corps)

    def refuse(self, code: int, nom: str, **entetes: str) -> None:
        corps = json.dumps({"status": code, "code": nom, "detail": "essai"}).encode()
        self.rend(code, corps, Content_Type="application/problem+json", **entetes)

    def do_GET(self) -> None:
        chemin = self.path.split("?")[0]
        if chemin == "/api/entetes":
            return self.rend(200, json.dumps(dict(self.headers.items())).encode(), Content_Type="application/json")
        if chemin == "/api/evenements":
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Connection", "close")
            self.end_headers()
            for i in range(5):
                self.wfile.write(f"id: {i}\ndata: {time.time()}\n\n".encode())
                self.wfile.flush()
                time.sleep(0.2)
            self.close_connection = True
            return None
        if chemin != "/interne/flux":
            return self.refuse(404, "inconnu")
        uri = self.headers["X-Forwarded-Uri"].split("?")[0]
        jeton, _, nom = uri.removeprefix("/flux/").partition("/")
        if jeton == "entetes":
            return self.rend(403, json.dumps(dict(self.headers.items())).encode())
        if jeton != "ok":
            code = {"refus": 403, "plein": 503}.get(jeton, 404)
            return self.refuse(code, jeton, **({"Retry_After": "7"} if code == 503 else {}))
        if nom == "sans":
            return self.rend(204)
        if nom == "efface.ts":
            (cache / "flux/passe1/efface.ts").unlink(missing_ok=True)
        return self.rend(204, X_Flux_Fichier=ACCORDE.get(nom, "flux/absent.ts"))


def demande(chemin: str, methode: str = "GET", *entetes: str) -> tuple[int, dict[str, str], bytes]:
    with socket.create_connection(("127.0.0.1", PORTE), timeout=20) as s:
        lignes = [f"{methode} {chemin} HTTP/1.1", "Host: essai", "Connection: close", *entetes]
        s.sendall("\r\n".join(lignes).encode() + b"\r\n\r\n")
        recu = b""
        while morceau := s.recv(1 << 18):
            recu += morceau
    tete, _, corps = recu.partition(b"\r\n\r\n")
    premiere, *reste = tete.decode("latin-1").split("\r\n")
    champs = {k.lower(): v for k, v in (ligne.split(": ", 1) for ligne in reste if ": " in ligne)}
    return int(premiere.split()[1]), champs, corps


def sert() -> None:
    global appli
    appli = http.server.ThreadingHTTPServer(("127.0.0.1", APPLI), Appli)
    threading.Thread(target=appli.serve_forever, daemon=True).start()


def verifie(nom: str, vrai: object, vu: object = "") -> None:
    global rates
    rates += not vrai
    print("bien " if vrai else "RATÉ ", nom, "" if vrai else vu)


def essais() -> None:
    c, h, b = demande("/flux/ok/0.mp4")
    verifie("segment mp4 de 10 Mo entier, type, longueur, cache privé", (c, h.get("content-type"), h.get("content-length"), h.get("cache-control"), b == GROS)
            == (200, "video/mp4", str(len(GROS)), "private, max-age=600", True), (c, h))
    c, h, b = demande("/flux/ok/0.mp4", "HEAD")
    verifie("HEAD : mêmes en-têtes, aucun corps", (c, h.get("content-length"), h.get("content-type"), b) == (200, str(len(GROS)), "video/mp4", b""), (c, h))
    c, h, b = demande("/flux/ok/0.mp4", "GET", "Range: bytes=1000-1999")
    verifie("Range : 206 et les bons octets", (c, h.get("content-range"), h.get("content-type"), b == GROS[1000:2000])
            == (206, f"bytes 1000-1999/{len(GROS)}", "video/mp4", True), (c, h))
    c, h, b = demande("/flux/ok/0.mp4", "GET", "Range: bytes=99999999-")
    verifie("Range hors du fichier : 416 non gardé", c == 416 and "cache-control" not in h, (c, h))
    c, h, _ = demande("/flux/ok/1.ts?v=2")
    verifie("ts : video/mp2t, paramètres ignorés", (c, h.get("content-type")) == (200, "video/mp2t"), (c, h))
    c, h, b = demande("/flux/ok/st-3.vtt", "GET", "Accept-Encoding: gzip")
    verifie("vtt de prep/ : text/vtt, compressé", (c, h.get("content-type"), h.get("content-encoding")) == (200, "text/vtt; charset=utf-8", "gzip"), (c, h))
    verifie("X-Flux-Fichier avec une barre en tête : accepté", demande("/flux/ok/barre.ts")[0] == 200)
    c, h, b = demande("/flux/ok/efface.ts")
    verifie("segment effacé entre l'accord et l'envoi : 404 non gardé", (c, b, h.get("cache-control")) == (404, b"", None), (c, h, b))
    for jeton, code in (("refus", 403), ("perdu", 404), ("plein", 503)):
        c, h, b = demande(f"/flux/{jeton}/0.mp4")
        verifie(f"refus {code} tel quel", c == code and h.get("content-type") == "application/problem+json" and json.loads(b)["code"] == jeton
                and h.get("retry-after") == ("7" if code == 503 else None) and "cache-control" not in h, (c, h, b))
    verifie("204 sans fichier désigné : 502", demande("/flux/ok/sans")[0] == 502)
    for nom in "abcdefghijklmno":
        c, _, b = demande(f"/flux/ok/{nom}.mp4")
        verifie(f"application trompée ({ACCORDE[nom + '.mp4']!r}) : rien", c == 502 and not b, (c, b[:80]))
    for methode in ("POST", "PUT", "DELETE"):
        c, _, b = demande("/flux/ok/0.mp4", methode, "Content-Length: 0")
        verifie(f"{methode} sur /flux : refusé", c == 405, c)

    forges = ("X-Flux-Fichier: secret.mp4", "x-flux-fichier: flux/passe1/0.mp4", "X-Flux-Uri: /etc/passwd", "X-Forwarded-For: 100.64.0.9",
              "X-Forwarded-Uri: /flux/ok/0.mp4", "Tailscale-User-Login: moi", "Forwarded: for=100.64.0.9", "Remote-User: moi")
    vus = {k.lower(): v for k, v in json.loads(demande("/flux/entetes/0.mp4", "GET", *forges)[2]).items()}
    verifie("en-têtes forgés : rien n'arrive à /interne/flux", not any(k.startswith(("x-flux", "tailscale", "remote")) or k == "forwarded" for k in vus)
            and vus["x-forwarded-for"] == "127.0.0.1" and vus["x-forwarded-uri"] == "/flux/entetes/0.mp4", vus)
    verifie("X-Flux-Fichier forgé et 204 sans fichier : 502", demande("/flux/ok/sans", "GET", *forges)[0] == 502)
    vus = {k.lower(): v for k, v in json.loads(demande("/api/entetes", "GET", *forges)[2]).items()}
    verifie("en-têtes forgés : rien n'arrive à /api", not any(k.startswith(("x-flux", "tailscale", "remote")) or k == "forwarded" for k in vus)
            and vus["x-forwarded-for"] == "127.0.0.1", vus)

    c, h, b = demande("/images/item1/fond.webp")
    verifie("image : immuable, webp", (c, h.get("cache-control"), h.get("content-type")) == (200, "public, max-age=31536000, immutable", "image/webp"), (c, h))
    c, h, _ = demande("/images/item1/absente.webp")
    verifie("image absente : 404 non gardé", (c, h.get("cache-control")) == (404, None), (c, h))
    c, h, b = demande("/fixes/films-1.webp")
    verifie("image fixe : courte durée", (c, h.get("cache-control")) == (200, "private, max-age=30"), (c, h))
    verifie("pas de liste des dossiers", all(demande(p)[0] == 404 for p in ("/images/", "/images/item1/", "/images/item1", "/fixes/")))

    remontees = ("..", "%2e%2e", "%2E%2e", "%252e%252e", "..%2f..", "%2e%2e%2f%2e%2e", "..%5c..", "....", ".%2e", "%c0%ae%c0%ae", "..;", ".")
    cibles = ("secret.mp4", "secret", "dehors.mp4", "flux/passe1/journal.txt", "flux/passe1/0.mp4", "prep/item1/st-3.vtt", "mesa/secret.bin", str(racine)[1:] + "/dehors.mp4")
    fuites, essaye = [], 0
    for prefixe in ("images", "fixes", "flux", "flux/ok", "assets", "images/item1", "", "images//", "interne", "IMAGES", "Flux"):
        for remontee in remontees:
            for profondeur in (0, 1, 2, 3, 9):
                for cible in cibles:
                    chemin = "/" + "/".join([prefixe, *[remontee] * profondeur, cible])
                    essaye += 1
                    c, _, b = demande(chemin)
                    if SECRET in b or b[:64] == GROS[:64] or b[:6] == b"WEBVTT":
                        fuites.append((c, chemin))
    verifie(f"{essaye} chemins forgés : aucun fichier hors de son dossier", not fuites, fuites[:10])
    verifie("chemin absolu et adresse entière en première ligne", all(SECRET not in demande(p)[2] for p in
            (f"http://essai{racine}/dehors.mp4", "http://essai/images/../secret.mp4", f"/{racine}/dehors.mp4", "/images/%00/../../secret.mp4")))
    verifie("/interne/flux de dehors : 404", demande("/interne/flux", "GET", "X-Forwarded-Uri: /flux/ok/0.mp4")[0] == 404)
    verifie("/interne/flux déguisé : jamais l'application", all(demande(p)[1].get("x-flux-fichier") is None and demande(p)[0] in (200, 404) for p in
            ("/%69nterne/flux", "//interne/flux", "/api/../interne/flux", "/INTERNE/flux")))

    with socket.create_connection(("127.0.0.1", PORTE), timeout=20) as s:
        s.sendall(b"GET /api/evenements HTTP/1.1\r\nHost: essai\r\nAccept-Encoding: gzip\r\nConnection: close\r\n\r\n")
        retards, recu = [], b""
        while morceau := s.recv(65536):
            recu += morceau
            retards += [time.time() - float(m) for m in re.findall(rb"data: ([\d.]+)", morceau)]
    verifie(f"SSE sans tampon : {len(retards)} messages, retard au plus {max(retards) * 1000:.1f} ms", len(retards) == 5 and max(retards) < 0.05, recu)

    # Un fichier effacé pendant l'envoi : le fichier ouvert reste lisible jusqu'au bout.
    with socket.create_connection(("127.0.0.1", PORTE), timeout=20) as s:
        s.sendall(b"GET /flux/ok/0.mp4 HTTP/1.1\r\nHost: essai\r\nConnection: close\r\n\r\n")
        recu = s.recv(4096)
        (cache / "flux/passe1/0.mp4").unlink()
        while morceau := s.recv(1 << 18):
            recu += morceau
    verifie("segment effacé pendant l'envoi : reçu entier", recu.partition(b"\r\n\r\n")[2] == GROS)

    # L'application redémarre : la requête attend au lieu d'échouer.
    appli.shutdown()
    appli.server_close()
    threading.Timer(1.5, sert).start()
    debut = time.time()
    c = demande("/flux/ok/1.ts")[0], demande("/api/entetes")[0]
    verifie(f"redémarrage de l'application : 200 après {time.time() - debut:.1f} s", c == (200, 200) and time.time() - debut > 1, c)

    c, h, _ = demande("/assets/app-abc.js", "GET", "Accept-Encoding: br, gzip")
    verifie("actif haché : immuable, précompressé", (c, h.get("content-encoding")) == (200, "br") and "immutable" in h.get("cache-control", ""), (c, h))
    c, h, _ = demande("/films/suite")
    verifie("adresse du site : la page, no-cache, CSP", c == 200 and h.get("cache-control") == "no-cache" and "content-security-policy" in h, (c, h))


def main() -> None:
    pose(site / "current/web/index.html", b"<!doctype html><title>essai</title>")
    pose(site / "shared/web/assets/app-abc.js", b"1;" * 2000)
    pose(site / "shared/web/assets/app-abc.js.br", b"faux brotli")
    pose(cache / "flux/passe1/0.mp4", GROS)
    pose(cache / "flux/passe1/1.ts", b"G" * 188 * 50)
    pose(cache / "flux/passe1/efface.ts", b"G")
    pose(cache / "prep/item1/st-3.vtt", b"WEBVTT\n\n" + b"00:01.000 --> 00:02.000\nBonjour\n\n" * 200)
    pose(cache / "images/item1/fond.webp", b"RIFF")
    pose(cache / "images/film.mp4", b"RIFF")
    pose(cache / "fixes/films-1.webp", b"RIFF")
    for prive in ("cache/secret.mp4", "cache/secret", "cache/mesa/secret.bin", "dehors.mp4",
                  "cache/flux/passe1/journal.txt", "cache/flux/passe1/.cache.mp4"):
        pose(racine / prive, SECRET)
    corps = (Path(__file__).resolve().parent.parent / "caddy-corps.template").read_text()
    for cle, valeur in {"@PORT@": str(APPLI), "@ROOT@": str(site), "@CACHE@": str(cache)}.items():
        corps = corps.replace(cle, valeur)
    corps = "\n".join("\t" + ligne if ligne else "" for ligne in corps.rstrip("\n").splitlines())
    fichier = racine / "Caddyfile"
    fichier.write_text(f"{{\n\tadmin off\n\tauto_https off\n}}\nhttp://:{PORTE} {{\n\tbind 127.0.0.1\n{corps}\n}}\n")
    environnement = {"HOME": str(racine), "PATH": os.environ["PATH"]}
    valide = subprocess.run(["caddy", "validate", "--config", str(fichier), "--adapter", "caddyfile"], env=environnement, capture_output=True, text=True)
    verifie("caddy validate sans remarque", valide.returncode == 0 and '"warn"' not in valide.stderr, valide.stderr)
    sert()
    with (racine / "caddy.log").open("w") as journal:
        caddy = subprocess.Popen(["caddy", "run", "--config", str(fichier), "--adapter", "caddyfile"], env=environnement, stdout=journal, stderr=journal)
        try:
            for _ in range(50):
                try:
                    socket.create_connection(("127.0.0.1", PORTE), timeout=1).close()
                    break
                except OSError:
                    time.sleep(0.1)
            essais()
        finally:
            caddy.terminate()
            caddy.wait(10)


try:
    main()
finally:
    shutil.rmtree(racine, ignore_errors=True)
print(f"{rates} essai(s) raté(s)." if rates else "Tout est bon.")
sys.exit(bool(rates))
