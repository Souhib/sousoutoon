"""Joue tout docs/api.md contre le banc d'essai (essai.sh), à travers la porte, comme le ferait le site.

    python3 -I client.py [<scénario> …]      sur le serveur ; sans argument, tous dans l'ordre, sauf « catalogue »

Chaque ligne dit « bien » ou « RATÉ » ; le code de sortie vaut 1 s'il y a un raté, 2 si une partie de jeu empêche
de commencer.
"""

import array
import http.client
import json
import os
import random
import socket
import statistics
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from fractions import Fraction
from pathlib import Path

PORTE, APPLI = ("127.0.0.1", 8421), ("127.0.0.1", 8420)
ORIGINE = "http://127.0.0.1:8421"
UNITE = "sousoutoon-banc"
BASE = "sousoutoon-banc-postgres"
CACHE = Path("/var/cache/sousoutoon-banc")
# À côté de la copie du dépôt, comme le banc.
EXEMPLES = Path(__file__).resolve().parents[3] / "exemples"
REGLAGES = Path.home() / ".config/sousoutoon/deploiement.env"
CATEGORIES = ["series", "animes", "dessins-animes", "films", "spectacles"]
CHAINES = [c + suite for c in CATEGORIES for suite in ("", "-2")]
TOUS_CODECS = ["hevc8", "hevc10", "av1", "av1_10"]
VOISINS = [f"100.64.0.{n}" for n in range(1, 10)]
TOLERANCE_S = 0.1
# Le muxeur MPEG-TS de ffmpeg part toujours de 1,4 s ; hls.js le retire.
DECALAGE_TS_S = 1.4
# Au-delà, le serveur refuse (docs/architecture.md). Une seule peut être HDR.
CONVERSIONS_MAX = 3

rates = 0
tampon = Path(tempfile.mkdtemp(prefix="client-"))


def dit(bon: bool, quoi: str) -> bool:
    global rates
    rates += not bon
    print(("bien  " if bon else "RATÉ  ") + quoi, flush=True)
    return bon


def note(quoi: str) -> None:
    print("      " + quoi, flush=True)


# --- Parler à l'API ------------------------------------------------------------


class Reponse:
    def __init__(self, statut: int, entetes: dict[str, str], corps: bytes) -> None:
        self.statut, self.entetes, self.corps = statut, entetes, corps

    @property
    def json(self) -> dict:
        return json.loads(self.corps)

    @property
    def code(self) -> str | None:
        """Le `code` d'un refus, ou ce qui n'a pas la forme promise."""
        if not self.entetes.get("content-type", "").startswith("application/problem+json"):
            return f"type {self.entetes.get('content-type')}"
        if set(self.json) != {"status", "code", "detail"} or self.json["status"] != self.statut:
            return f"forme {self.json}"
        return self.json["code"]


class Voisin:
    """Un navigateur : une personne, une connexion gardée ouverte."""

    def __init__(self, adresse: str | None = None, vers: tuple[str, int] = PORTE, origine: str | None = ORIGINE) -> None:
        self.adresse, self.vers, self.origine = adresse, vers, origine
        self.prise = http.client.HTTPConnection(*vers, timeout=30)

    def demande(self, methode: str, chemin: str, corps: object = None, brut: bytes | None = None, **plus: str) -> Reponse:
        entetes = {"Accept-Encoding": "identity"}
        if self.adresse:
            entetes["X-Essai-Adresse" if self.vers == PORTE else "X-Forwarded-For"] = self.adresse
        if self.origine and methode != "GET":
            entetes["Origin"] = self.origine
        if corps is not None:
            brut, entetes["Content-Type"] = json.dumps(corps).encode(), "application/json"
        entetes |= {nom.replace("_", "-"): valeur for nom, valeur in plus.items()}
        for essai in (1, 2):
            try:
                self.prise.request(methode, chemin, brut, entetes)
                r = self.prise.getresponse()
                return Reponse(r.status, {n.lower(): v for n, v in r.getheaders()}, r.read())
            except (http.client.HTTPException, ConnectionError):
                # Une connexion gardée a pu être fermée en face, au redémarrage.
                self.prise.close()
                if essai == 2:
                    raise
        raise AssertionError

    def lit(self, chemin: str) -> Reponse:
        return self.demande("GET", chemin)

    def antenne(self) -> dict:
        return self.lit("/api/antenne").json

    def ouvre(self, chaine: str, seq: int | None = None, position_ms: int | None = None, **choix: object) -> Reponse:
        demande = {"chaine": chaine, "seq": seq, "position_ms": position_ms, "codecs": TOUS_CODECS, "qualite": "auto", "audio": None, "incruste": None}
        return self.demande("POST", "/api/seances", demande | choix)

    def vie(self, jeton: str, position_ms: int, en_pause: bool = False) -> Reponse:
        return self.demande("POST", f"/api/seances/{jeton}/vie", {"position_ms": position_ms, "en_pause": en_pause})

    def fin(self, jeton: str) -> Reponse:
        # Comme `sendBeacon` : pas de corps.
        return self.demande("POST", f"/api/seances/{jeton}/fin", brut=b"")


class Fil(threading.Thread):
    """Le fil d'événements d'une page ouverte."""

    def __init__(self, adresse: str | None = None) -> None:
        super().__init__(daemon=True)
        self.recus: list[tuple[float, int, str, dict]] = []
        self.prise = http.client.HTTPConnection(*PORTE, timeout=40)
        self.prise.request("GET", "/api/evenements", headers={"X-Essai-Adresse": adresse} if adresse else {})
        self.reponse = self.prise.getresponse()
        self.start()

    def run(self) -> None:
        champs: dict[str, str] = {}
        try:
            for ligne in self.reponse:
                texte = ligne.decode().rstrip("\n")
                if texte:
                    nom, _, valeur = texte.partition(":")
                    champs[nom] = valeur.removeprefix(" ")
                    continue
                if "data" in champs:
                    self.recus.append((time.time(), int(champs["id"]), champs["event"], json.loads(champs["data"])))
                champs = {}
        except (OSError, ValueError, AttributeError, http.client.HTTPException):
            pass

    def attend(self, genre: str, bon=lambda _: True, delai: float = 15, depuis: float = 0) -> dict | None:
        limite = time.time() + delai
        while time.time() < limite:
            for quand, _, nom, donnees in list(self.recus):
                if nom == genre and quand >= depuis and bon(donnees):
                    return donnees
            time.sleep(0.05)
        return None

    def ferme(self) -> None:
        if self.prise.sock:
            self.prise.sock.shutdown(socket.SHUT_RDWR)
        self.prise.close()


# --- Regarder ce qui arrive ------------------------------------------------------


class Liste:
    """Une liste HLS : l'adresse, le début et la fin de chaque segment."""

    def __init__(self, texte: str) -> None:
        self.texte, self.entete, self.segments = texte, None, []
        debut = duree = 0.0
        for ligne in texte.splitlines():
            if ligne.startswith("#EXT-X-MAP:"):
                self.entete = ligne.split('"')[1]
            elif ligne.startswith("#EXTINF:"):
                duree = float(ligne[8:].split(",")[0])
            elif ligne and not ligne.startswith("#"):
                self.segments.append((ligne, debut, debut + duree))
                debut += duree
        self.fin = debut

    def rang(self, instant_s: float) -> int:
        return next((i for i, (_, _, fin) in enumerate(self.segments) if instant_s < fin), len(self.segments) - 1)


def commande(*mots: str) -> bytes:
    return subprocess.run(["nice", "-n", "10", *mots], capture_output=True, check=True, stdin=subprocess.DEVNULL).stdout


def paquets(fichier: Path) -> dict[str, list[tuple[float, float, bool]]]:
    """Par genre de piste : (instant, durée, image clé), dans l'ordre d'affichage."""
    brut = commande("ffprobe", "-v", "error", "-show_entries", "packet=codec_type,pts_time,duration_time,flags", "-of", "json", str(fichier))
    rendu: dict[str, list] = {"video": [], "audio": []}
    for p in json.loads(brut)["packets"]:
        if "pts_time" in p:
            rendu[p["codec_type"]].append((float(p["pts_time"]), float(p.get("duration_time", 0)), "K" in p["flags"]))
    return {genre: sorted(l) for genre, l in rendu.items()}


class Lecture:
    """Une séance regardée : ses segments téléchargés, puis vérifiés."""

    def __init__(self, voisin: Voisin, seance: dict) -> None:
        self.voisin, self.seance = voisin, seance
        self.jeton = seance["jeton"]
        r = voisin.lit(seance["liste"])
        assert r.statut == 200, (r.statut, r.corps)
        self.liste = Liste(r.corps.decode())
        self.ts = seance["mode"] == "repli"
        self.fichiers: list[tuple[int, Path]] = []
        self.entete = b""

    def segment(self, i: int) -> Reponse:
        return self.voisin.lit(self.liste.segments[i][0])

    def lire(self, depuis_s: float, duree_s: float) -> float:
        """Télécharge `duree_s` de film ; rend le temps mis pour le premier segment."""
        depart, premier = time.time(), 0.0
        self.fichiers.clear()
        if self.liste.entete:
            self.entete = self.voisin.lit(self.liste.entete).corps
        i = self.liste.rang(depuis_s)
        while i < len(self.liste.segments) and (not self.fichiers or self.liste.segments[i][1] < depuis_s + duree_s):
            r = self.segment(i)
            assert r.statut == 200, (i, r.statut, r.corps)
            premier = premier or time.time() - depart
            f = tampon / f"{self.jeton[:8]}-{i}"
            f.write_bytes(self.entete + r.corps)
            self.fichiers.append((i, f))
            i += 1
        return premier

    def verifier(self) -> str | None:
        """Ce qui cloche dans les instants, ou rien. L'image clé de chaque segment est à l'heure dite, et
        l'ensemble n'a ni trou ni doublon, image et son."""
        decalage = DECALAGE_TS_S if self.ts else 0.0
        images: list[tuple[float, float, bool]] = []
        fin_son: float | None = None
        for i, f in self.fichiers:
            p = paquets(f)
            debut = self.liste.segments[i][1]
            cles = [t for t, _, cle in p["video"] if cle]
            if not cles:
                return f"segment {i} sans image clé"
            # Quelques spectacles n'ont leur première image qu'une demi-seconde après le début.
            if abs(cles[0] - decalage - debut) > TOLERANCE_S and not (i == 0 and self.trou_du_fichier(-0.02, cles[0] - decalage)):
                return f"segment {i} : image clé à {cles[0] - decalage:.3f} au lieu de {debut:.3f}"
            # Les images d'un hevc à GOP ouvert qui précèdent la clé d'où l'on part s'appuient sur des images
            # absentes : aucun lecteur ne les montre, et ffmpeg les date comme il peut.
            images += p["video"] if images else [x for x in p["video"] if x[0] >= cles[0]]
            if self.seance["audio"] is None:
                continue
            if not p["audio"]:
                return f"segment {i} sans son"
            # ffmpeg coupe le son quand l'image clé arrive, un peu avant qu'elle ne s'affiche.
            if fin_son is None and abs(p["audio"][0][0] - decalage - debut) > 0.25:
                return f"le son commence à {p['audio'][0][0] - decalage:.3f} au lieu de {debut:.3f}"
            for t, d, _ in p["audio"]:
                # Une trame de son dure 21 à 23 ms. À une couture, il peut en manquer une ; deux répétées ne
                # gênent pas, le navigateur remplace.
                if fin_son is not None and not -0.05 < t - fin_son < 0.03:
                    return f"son : {t - fin_son:+.3f} s à {fin_son - decalage:.3f} (segment {i})"
                fin_son = t + d
        images.sort()
        for (a, _, _), (b, _, _) in zip(images, images[1:]):
            # Un mkv peut ne pas dater le décodage de ses toutes premières images : ffmpeg les range comme il peut.
            if a - decalage < 0.1:
                continue
            if b - a < 0.0005 or (b - a > 0.09 and not self.trou_du_fichier(a - decalage, b - decalage)):
                return f"image : {b - a:.3f} s entre deux à {a - decalage:.3f}"
        # Un segment peut finir quelques images avant la clé du suivant (GOP ouvert), et son son avec.
        dernier = self.liste.segments[self.fichiers[-1][0]][2]
        for nom, t in (("image", images[-1][0] + images[-1][1]), ("son", fin_son)):
            if t is not None and t - decalage < dernier - 0.4:
                return f"{nom} jusqu'à {t - decalage:.3f}, attendu jusqu'à {dernier:.3f}"
        return None

    def trou_du_fichier(self, a: float, b: float) -> bool:
        """Manque-t-il aussi des images à cet endroit dans le fichier ?"""
        chemin = source_de(self.seance["passage"])["chemin"]
        brut = commande("ffprobe", "-v", "error", "-select_streams", "v:0", "-read_intervals", f"{max(0, a - 5):.3f}%{b + 1:.3f}",
                        "-show_entries", "packet=pts_time", "-of", "csv=p=0", chemin).decode()
        instants = sorted(float(x.strip(",")) for x in brut.split() if x.strip(",") != "N/A")
        # Le bord droit a pu être avancé : on compte les images qui manquent, pas leur place.
        return not any(a + 0.01 < t < b - 0.01 for t in instants) or max((y - x for x, y in zip(instants, instants[1:])), default=0) >= b - a - 0.05

    def colle(self) -> Path:
        """Les segments bout à bout, lisibles par ffmpeg."""
        f = tampon / f"{self.jeton[:8]}-tout"
        f.write_bytes(self.entete + b"".join(x.read_bytes()[len(self.entete):] for _, x in self.fichiers))
        return f

    def oublie(self) -> None:
        for f in tampon.glob(f"{self.jeton[:8]}-*"):
            f.unlink()


# --- Comparer au vrai fichier -------------------------------------------------


def en_base(requete: str) -> str:
    return commande("docker", "exec", BASE, "psql", "-U", "sousoutoon", "-At", "-c", requete).decode().strip()


def source_de(passage: dict) -> dict:
    return json.loads(en_base(
        f"select f.source from programmes p join fiches f on f.id = p.item where p.chaine = '{passage['chaine']}' and p.seq = {int(passage['seq'])}"))


def est_hdr(passage: dict) -> bool:
    return any(p["genre"] == "video" and not p["sdr"] for p in source_de(passage)["pistes"])


CADENCE = 8000


def enveloppe(fichier: str, depuis_s: float, duree_s: float, piste: str) -> list[float]:
    """Le volume du son, par pas de 10 ms."""
    brut = commande("ffmpeg", "-v", "error", "-nostdin", "-ss", f"{depuis_s:.3f}", "-i", fichier, "-t", f"{duree_s:.3f}", "-map", piste,
                    "-af", f"aresample={CADENCE}:async=1:first_pts=0", "-ac", "1", "-f", "s16le", "-")
    x = array.array("h", brut[: len(brut) // 2 * 2])
    pas = CADENCE // 100
    return [sum(abs(v) for v in x[i: i + pas]) / pas for i in range(0, len(x) - pas, pas)]


def pq(nits: float) -> float:
    """Une lumière comme l'écrit un film HDR10 : de 0 à 1, pour 10 000 nits (SMPTE ST 2084)."""
    y = (nits / 10_000) ** 0.1593017578125
    return ((0.8359375 + 18.8515625 * y) / (1 + 18.6875 * y)) ** 78.84375


def en_sdr(pic_nits: float) -> str:
    """Le filtre qui ramène un film HDR10 en SDR, avec le blanc à 203 nits, par la courbe de la norme (BT.2390). Le serveur suit la
    même, mais sur la carte : ici, le processeur fait tout, et les deux calculs n'ont rien en commun."""
    pic = pq(max(pic_nits, 204))
    blanc = pq(203) / pic
    genou = 2 * blanc - 1
    # Rien ne change jusqu'au genou ; ensuite, une courbe douce mène le pic du film au blanc. `ld(0)` : la lumière, 1 au pic ;
    # `ld(1)` : le chemin fait depuis le genou.
    courbe = (f"st(0,val/maxval/{pic});st(1,clip((ld(0)-{genou})/{1 - genou},0,1));maxval*{pic}*if(lt(ld(0),{genou}),ld(0),"
              f"(2*ld(1)^3-3*ld(1)^2+1)*{genou}+(ld(1)^3-2*ld(1)^2+ld(1))*{1 - genou}+(3*ld(1)^2-2*ld(1)^3)*{blanc})")
    return (f"format=yuv444p10,zscale=matrix=gbr:range=full,format=gbrp12,lutrgb=r='{courbe}':g='{courbe}':b='{courbe}',"
            "zscale=transfer=linear:npl=203,format=gbrpf32le,zscale=primaries=bt709:transfer=bt709:matrix=bt709:range=limited,format=yuv420p,")


def vignettes(fichier: str, depuis_s: float, duree_s: float, piste: str, zero_s: float, avant: str = "") -> list[tuple[float, bytes]]:
    """Des images de 16 sur 9 en gris, et leur instant depuis `zero_s`, à l'horloge du fichier. `avant` : un filtre de plus."""
    # `-copyts` : sans lui, ffmpeg compte depuis la première image d'un MPEG-TS, et non depuis son début, où il y a déjà du son.
    # L'écart faisait comparer chaque image à sa voisine. Et l'on réduit en deux temps, puis on passe au gris : d'un coup, ffmpeg
    # arrondit mal, jusqu'à dix crans sur 255 pour une image de 3840 points de large.
    r = subprocess.run(["nice", "-n", "10", "ffmpeg", "-v", "error", "-nostdin", "-copyts", "-ss", f"{depuis_s:.3f}", "-t", f"{duree_s:.3f}", "-i", fichier, "-map", piste,
                        "-vf", f"scale=320:180:flags=area,{avant}scale=16:9:flags=area,format=yuv420p,format=gray,setpts=PTS-{zero_s:.3f}/TB,metadata=mode=add:key=x:value=1,metadata=mode=print:file=/dev/stderr",
                        "-fps_mode", "passthrough", "-f", "rawvideo", "-"], capture_output=True, check=True, stdin=subprocess.DEVNULL)
    instants = [float(l.split("pts_time:")[1]) for l in r.stderr.decode().splitlines() if "pts_time:" in l]
    # Le filtre annonce quelques images de plus que ffmpeg n'en écrit.
    return [(t, r.stdout[i * 144: i * 144 + 144]) for i, t in enumerate(instants) if (i + 1) * 144 <= len(r.stdout)]


def meilleur_decalage(a: list[float], b: list[float], portee: int) -> tuple[int, float]:
    """Le décalage de `b` qui ressemble le plus à `a`, et la corrélation à cet endroit."""
    meilleur = (0, -2.0)
    for d in range(-portee, portee + 1):
        x, y = (a[: len(a) - d], b[d:]) if d >= 0 else (a[-d:], b)
        n = min(len(x), len(y))
        if n < 100:
            continue
        x, y = x[:n], y[:n]
        if min(x) == max(x) or min(y) == max(y):
            continue
        c = statistics.correlation(x, y)
        if c > meilleur[1]:
            meilleur = (d, c)
    return meilleur


def ressemblance(x: bytes, y: bytes) -> float:
    """Le même dessin, quelle que soit la lumière ? 1 : le même ; 0 : rien à voir, ou une image unie."""
    return statistics.correlation(x, y) if min(x) < max(x) and min(y) < max(y) else 0.0


def comparer(l: Lecture, source: dict, faute_s: float = 0.0) -> None:
    """Ce qu'on reçoit à l'instant T est-il ce que le fichier contient à l'instant T ? `faute_s` décale exprès
    la comparaison, pour prouver qu'elle voit un écart."""
    decalage = DECALAGE_TS_S if l.ts else 0.0
    debut = l.liste.segments[l.fichiers[0][0]][1]
    tout = str(l.colle())
    # `-ss` compte depuis le premier instant du fichier : pour des segments, c'est leur début.
    premier = float(json.loads(commande("ffprobe", "-v", "error", "-show_entries", "format=start_time", "-of", "json", tout))["format"]["start_time"])
    video = next(p for p in source["pistes"] if p["genre"] == "video")
    sonde = json.loads(commande("ffprobe", "-v", "error", "-select_streams", str(video["index"]), "-read_intervals", f"{debut:.3f}%+#1", "-show_entries",
                                "format=start_time:frame=color_transfer:frame_side_data=side_data_type,max_luminance", "-of", "json", source["chemin"]))
    depart_source = float(sonde["format"].get("start_time", 0))
    t0 = premier - decalage + 1.0 + faute_s
    if l.seance["audio"] is not None:
        a = enveloppe(tout, 1.0, 12, "0:a:0")
        b = enveloppe(source["chemin"], t0 - depart_source, 12, f"0:{l.seance['audio']}")
        d, c = meilleur_decalage(a, b, 100)
        if max(a, default=0) < 5:
            note("son : passage muet, rien à comparer")
        else:
            # Au collage de deux morceaux, une trame de 21 ms peut se répéter : la ressemblance baisse, sans plus.
            dit(abs(d) <= 10 and c > 0.7, f"le son est celui du fichier, à {d * 10:+d} ms (ressemblance {c:.2f}), piste {l.seance['audio']}")
    image = (sonde.get("frames") or [{}])[0]
    reglages = image.get("side_data_list", [])
    pic = next((float(Fraction(x["max_luminance"])) for x in reglages if "max_luminance" in x), None)
    # Un Dolby Vision sans image HDR10, ou un film HLG, reste tel quel : ici, on ne sait pas les convertir, et leur dessin suffit.
    hdr10 = image.get("color_transfer") == "smpte2084"
    hdr = hdr10 or image.get("color_transfer") == "arib-std-b67" or not video["sdr"]
    # Le HDR10+ et le Dolby Vision changent la lumière d'une scène à l'autre : la carte en tient compte, pas nous.
    fidele = hdr10 and pic is not None and not any("HDR10+" in x["side_data_type"] or "Dolby Vision" in x["side_data_type"] for x in reglages)
    # Depuis le tout début : ffmpeg ne sait pas se placer dans un si court MPEG-TS.
    a = vignettes(tout, 0, 2.5, "0:v:0", debut + decalage)
    b = vignettes(source["chemin"], max(0.0, debut + faute_s - 0.5 - depart_source), 3.5, f"0:{video['index']}", debut + faute_s, en_sdr(pic or 1000) if hdr10 else "")
    if not dit(len(a) > 20 and len(b) > 20, f"images à comparer ({len(a)} et {len(b)})"):
        return
    recu = b"".join(x for _, x in a)
    # Ce que montre le fichier aux mêmes instants, si l'on suppose un retard de `d`.
    fichier = {d / 1000: b"".join(min(b, key=lambda y: abs(y[0] - t - d / 1000))[1] for t, _ in a) for d in range(-480, 481, 40)}
    ecarts = {d: statistics.fmean(abs(p - q) for p, q in zip(recu, y)) for d, y in fichier.items()}
    # D'une conversion à l'autre, la lumière change un peu, pas le dessin : c'est lui qui dit le retard. Une image presque unie
    # n'en a pas.
    par_dessin = hdr and statistics.pstdev(fichier[0.0]) > 3
    notes = {d: 100 * (1 - ressemblance(recu, y)) for d, y in fichier.items()} if par_dessin else ecarts
    # Dans un plan fixe tous les retards se valent : on ne retient un écart que s'il est nettement meilleur.
    d = min(notes, key=lambda d: (notes[d] > min(notes.values()) * 1.2 + 0.5, abs(d)))
    pareil = ressemblance(recu, fichier[d])
    # Un film HDR10 se juge comme un autre. Quand la lumière change d'une scène à l'autre, deux conversions justes diffèrent un peu
    # plus ; et sans référence à nous, elle ne dit rien. On demande alors un dessin identique.
    limite = 8 if not hdr or fidele or pareil < 0.95 else 16 if hdr10 else 255
    dit(abs(d) <= TOLERANCE_S and ecarts[d] < limite,
        f"l'image est celle du fichier, à {d * 1000:+.0f} ms (différence {ecarts[d]:.1f} sur 255, {max(ecarts.values()):.1f} au pire"
        + (f", ressemblance {pareil:.2f}, HDR" if hdr else "") + f"), à partir de {debut:.0f} s")


# --- Le service vu de la machine -----------------------------------------------------


def groupe() -> Path:
    return Path("/sys/fs/cgroup" + commande("systemctl", "show", UNITE, "-p", "ControlGroup", "--value").decode().strip())


def ffmpegs(motif: str = "/flux/") -> list[int]:
    """Les ffmpeg de passes en cours dans le service (ni contrôles, ni images fixes)."""
    trouves = []
    for pid in (groupe() / "cgroup.procs").read_text().split():
        try:
            mots = Path(f"/proc/{pid}/cmdline").read_bytes().split(b"\0")
        except OSError:
            continue
        if b"ffmpeg" in mots and any(motif.encode() in m for m in mots):
            trouves.append(int(pid))
    return trouves


def attend_sans_ffmpeg(delai: float, sauf: int = 0) -> float | None:
    """Le temps qu'il a fallu pour n'en plus voir que `sauf`. Une passe qu'on ferme met quelques centièmes à mourir."""
    depart = time.time()
    while time.time() - depart < delai:
        if len(ffmpegs()) <= sauf:
            return time.time() - depart
        time.sleep(0.1)
    return None


def memoire() -> tuple[int, int]:
    """Mio résidents de l'application seule, et du service entier."""
    principal = commande("systemctl", "show", UNITE, "-p", "MainPID", "--value").decode().strip()
    rss = next(int(l.split()[1]) for l in Path(f"/proc/{principal}/status").read_text().splitlines() if l.startswith("VmRSS"))
    anon = next(int(l.split()[1]) for l in (groupe() / "memory.stat").read_text().splitlines() if l.startswith("anon "))
    return rss // 1024, anon >> 20


def garde(nom: str, valeur: object) -> None:
    """Range une vraie réponse, pour la confronter aux types du site (confronter.py)."""
    EXEMPLES.mkdir(parents=True, exist_ok=True)
    (EXEMPLES / f"{nom}.json").write_text(json.dumps(valeur, ensure_ascii=False, indent=1))


# --- Les scénarios ----------------------------------------------------------------


def au_direct(seance: dict, demandee: float, ouverte: float) -> bool:
    """La séance s'ouvre-t-elle à ce qui passait quand on l'a demandée ? Le serveur a lu l'heure entre ces deux instants : ni le
    temps qu'il a mis, ni celui de la lecture qui suit n'y changent rien."""
    debut, dernier = seance["passage"]["debut_ms"], seance["duree_ms"] - 1000
    marge = TOLERANCE_S * 1000
    return min(demandee * 1000 - debut, dernier) - marge <= seance["position_ms"] <= min(ouverte * 1000 - debut, dernier) + marge


def lectures() -> None:
    """Les routes qui ne font que lire, et les réglages."""
    v = Voisin()
    r = v.lit("/api/health")
    dit(r.statut == 200 and r.json == {"ok": True, "base": True, "grille": True}, f"santé : {r.corps.decode()}")
    a = v.antenne()
    garde("Antenne", a)
    dit([c["id"] for c in a["chaines"]] == CHAINES, "dix chaînes, dans l'ordre")
    dit([(c["categorie"], c["numero"]) for c in a["chaines"]] == [(c, n) for c in CATEGORIES for n in (1, 2)], "deux par catégorie, numérotées")
    for x, y in zip(a["chaines"][::2], a["chaines"][1::2]):
        ensemble = [p["titre"] for p in x["passages"] for q in y["passages"]
                    if p["titre"] == q["titre"] and p["debut_ms"] < q["fin_ms"] and q["debut_ms"] < p["fin_ms"]]
        dit(not ensemble, f"{x['categorie']} : jamais le même titre en même temps sur les deux" + (f" : {ensemble}" if ensemble else ""))
    dit(all(len(c["passages"]) == 12 for c in a["chaines"]), "douze programmes par chaîne")
    dit(abs(a["maintenant_ms"] - time.time() * 1000) < 100, "l'heure du serveur")
    for c in a["chaines"]:
        p = c["passages"]
        bon = p[0]["debut_ms"] <= a["maintenant_ms"] < p[0]["fin_ms"] and all(
            x["fin_ms"] == y["debut_ms"] and x["seq"] + 1 == y["seq"] and y["chaine"] == c["id"] for x, y in zip(p, p[1:]))
        dit(bon, f"{c['id']} : le premier est en cours, la suite sans trou")
        images = [i for x in p for i in x["images"].values() if i]
        tailles = [(r := v.lit(i)).statut == 200 and r.corps[8:12] == b"WEBP" and "immutable" in r.entetes["cache-control"] for i in images[:6]]
        dit(all(tailles), f"{c['id']} : {len(images)} images annoncées, les {len(tailles)} premières servies")
    seq = a["chaines"][0]["passages"][0]["seq"]
    r = v.lit(f"/api/chaines/series/programmes?depuis={seq}&nombre=24")
    garde("Programmes", r.json)
    dit([p["seq"] for p in r.json["passages"]] == list(range(seq, seq + len(r.json["passages"]))) and len(r.json["passages"]) >= 16, "programmes, 24 demandés")
    dit(v.lit("/api/chaines/series/programmes?depuis=0&nombre=1").json["passages"][0]["seq"] == 0, "programmes passés compris")
    dit(v.lit("/api/chaines/series/programmes").statut == 200, "programmes sans paramètre")

    moi = v.lit("/api/moi").json
    garde("Moi", moi)
    dit(moi["admin"] is True, "le propriétaire est administrateur")
    autre = Voisin(VOISINS[0])
    dit(autre.lit("/api/moi").json["admin"] is False, "un voisin ne l'est pas")
    voulu = {"langue": "vo", "sous_titres": "toujours", "voyage": False}
    r = autre.demande("PUT", "/api/moi/reglages", voulu)
    dit(r.statut == 200 and r.json == voulu and autre.lit("/api/moi").json["reglages"] == voulu, "réglages écrits et relus")
    dit(v.lit("/api/moi").json["reglages"] == moi["reglages"], "sans toucher à ceux des autres")
    autre.demande("PUT", "/api/moi/reglages", {"langue": "vf", "sous_titres": "auto", "voyage": True})
    r = v.lit("/api/status")
    garde("Statut", r.json)
    dit(r.statut == 200 and r.json["verdict"] in ("bon", "panne"), f"état détaillé pour l'administrateur : {r.json['verdict']}, {[p['key'] for p in r.json['problems']]}")
    dit(Voisin(vers=APPLI).lit("/api/status").statut == 200, "état détaillé depuis la machine elle-même")


def refus() -> None:
    """Chaque refus promis, avec son code."""
    v, voisin = Voisin(), Voisin(VOISINS[0])
    a = v.antenne()
    seq = {c["id"]: c["passages"][0]["seq"] for c in a["chaines"]}

    def attend(r: Reponse, statut: int, code: str, quoi: str) -> None:
        dit((r.statut, r.code) == (statut, code), f"{quoi} : {r.statut} {r.code}")

    attend(v.lit("/api/rien"), 404, "inconnu", "adresse inconnue")
    attend(v.demande("DELETE", "/api/antenne"), 405, "invalide", "méthode inconnue")
    attend(v.lit("/api/chaines/sport/programmes"), 404, "inconnu", "chaîne inconnue")
    for q in ("nombre=0", "nombre=25", "nombre=x", "depuis=-1", "depuis=99999999999999999999"):
        attend(v.lit(f"/api/chaines/films/programmes?{q}"), 400, "invalide", f"programmes?{q}")
    attend(Voisin("8.8.8.8").lit("/api/antenne"), 403, "interdit", "hors du tailnet")
    attend(Voisin("8.8.8.8").lit("/api/evenements"), 403, "interdit", "événements hors du tailnet")
    attend(Voisin(vers=APPLI).lit("/api/antenne"), 403, "interdit", "sans adresse, sur l'application")
    attend(voisin.lit("/api/status"), 403, "interdit", "état détaillé pour un voisin")
    for nom, o in (("étrangère", "https://ailleurs.example"), ("absente", None)):
        w = Voisin(origine=o)
        attend(w.ouvre("films"), 403, "interdit", f"séance, origine {nom}")
        attend(w.demande("PUT", "/api/moi/reglages", {"langue": "vf", "sous_titres": "auto", "voyage": True}), 403, "interdit", f"réglages, origine {nom}")
    attend(v.demande("PUT", "/api/moi/reglages", {"langue": "de", "sous_titres": "auto", "voyage": True}), 400, "invalide", "réglage inconnu")
    attend(v.demande("PUT", "/api/moi/reglages", brut=b"{"), 400, "invalide", "corps qui n'est pas du JSON")
    r = v.demande("PUT", "/api/moi/reglages", brut=b" " * 5000)
    dit(r.statut == 413, f"corps de 5 000 octets : {r.statut} {r.corps[:80]!r}")
    attend(v.ouvre("sport"), 404, "inconnu", "séance, chaîne inconnue")
    attend(v.ouvre("films", seq["films"] + 5000, 0), 404, "inconnu", "séance, programme inconnu")
    attend(v.ouvre("films", seq["films"] + 3, 0), 409, "pas_encore", "séance, programme à venir")
    attend(v.ouvre("films", qualite="4k"), 400, "invalide", "séance, qualité inconnue")
    attend(v.ouvre("films", audio=77), 400, "invalide", "séance, piste audio inconnue")
    attend(v.ouvre("films", incruste=1), 400, "invalide", "séance, incruster autre chose qu'une image")
    attend(v.demande("POST", "/api/seances", {"chaine": 3}), 400, "invalide", "séance, corps de travers")
    attend(v.vie("A" * 24, 0), 404, "inconnu", "vie, séance perdue")
    attend(v.lit(f"/api/flux/{'A' * 24}/liste.m3u8"), 404, "inconnu", "liste, séance perdue")
    attend(v.lit(f"/flux/{'A' * 24}/0.mp4"), 404, "inconnu", "segment, séance perdue")
    s = v.ouvre("dessins-animes").json
    j = s["jeton"]
    attend(voisin.lit(s["liste"]), 404, "inconnu", "la liste d'un autre")
    attend(voisin.lit(f"/flux/{j}/i.mp4"), 404, "inconnu", "le segment d'un autre")
    attend(voisin.vie(j, 0), 404, "inconnu", "la vie d'un autre")
    dit(voisin.fin(j).statut == 204 and v.vie(j, 0).statut == 204, "un voisin ne ferme pas la séance d'un autre")
    for nom in ("99999.mp4", "0.mkv", "init.mp4", "journal", "st-77.vtt", "..%2f..%2fimages", "0.mp4%00"):
        r = v.lit(f"/flux/{j}/{nom}")
        # « .. » sort de /flux et retombe sur la page du site : aucun fichier du cache, c'est ce qui compte.
        dit(r.statut in (400, 404) or r.corps.startswith(b"<!doctype html>"), f"/flux/…/{nom} : {r.statut}")
    attend(v.vie(j, -5), 400, "invalide", "vie, position négative")
    dit(v.demande("GET", "/interne/flux", X_Forwarded_Uri=f"/flux/{j}/0.mp4").statut == 404, "/interne est fermé de dehors")
    dit(v.fin(j).statut == 204 and v.vie(j, 0).statut == 404, "séance finie, séance perdue")
    dit(v.fin(j).statut == 204, "finir deux fois ne gêne pas")
    r = Voisin(vers=APPLI, adresse=VOISINS[0]).lit("/interne/flux")
    dit(r.statut == 404, f"/interne/flux sans adresse demandée : {r.statut}")


def direct() -> None:
    """Le direct des dix chaînes : délai, instants, contenu."""
    v = Voisin()
    for chaine in CHAINES:
        depart = time.time()
        r = v.ouvre(chaine)
        if not dit(r.statut == 201, f"{chaine} : ouverte ({r.statut})"):
            note(r.corps.decode())
            continue
        s, ouverte = r.json, time.time() - depart
        garde(f"Seance-{chaine}", s)
        l = Lecture(v, s)
        l.lire(s["position_ms"] / 1000, 0)
        premier = time.time() - depart
        dit(au_direct(s, depart, depart + ouverte) and premier < 3, f"{chaine} : en direct, {s['mode']}, ouverte en {ouverte:.2f} s, premier segment en {premier:.2f} s")
        l.lire(s["position_ms"] / 1000, 30)
        d = l.verifier()
        dit(d is None, f"{chaine} : 30 s, {len(l.fichiers)} segments, instants justes" + (f" : {d}" if d else ""))
        dit(abs(l.liste.fin * 1000 - s["duree_ms"]) < 50, f"{chaine} : la liste dure {l.liste.fin:.0f} s")
        comparer(l, source_de(s["passage"]))
        dit(v.vie(s["jeton"], s["position_ms"] + 30_000).statut == 204, f"{chaine} : vie")
        v.fin(s["jeton"])
        l.oublie()
    t = attend_sans_ffmpeg(5)
    dit(t is not None, f"plus aucun ffmpeg après la dernière fin ({t})")


def allers_retours() -> None:
    """Retour au début, retour au direct, saut au milieu : une séance neuve à chaque fois, comme le site."""
    v = Voisin()
    for chaine, choix in (("series", {}), ("films", {}), ("films", {"qualite": "480", "codecs": []})):
        s = v.ouvre(chaine, **choix).json
        duree = s["duree_ms"]
        seq = s["passage"]["seq"]
        for nom, position in (("début", 0), ("direct", None)):
            depart = time.time()
            n = v.ouvre(chaine, seq, position, **choix).json
            au_bon_endroit = n["position_ms"] == 0 if position == 0 else au_direct(n, depart, time.time())
            v.fin(s["jeton"])
            s = n
            l = Lecture(v, s)
            premier = time.time() - depart + l.lire(s["position_ms"] / 1000, 8)
            # Une conversion HDR va moins vite que les autres : elle doit seulement aller plus vite que la lecture.
            lues = time.time() - depart
            d = l.verifier()
            dit(d is None and au_bon_endroit and premier < 4 and lues < 8,
                f"{chaine} {s['mode']} : retour au {nom}, à {s['position_ms'] / 1000:.0f} s, premier segment en {premier:.2f} s, 8 s lues en {lues:.2f} s" + (f" : {d}" if d else ""))
            if nom == "début":
                comparer(l, source_de(s["passage"]))
            l.oublie()
        # Dans la même séance, le lecteur saute où il veut : hls.js demande juste un autre segment.
        l = Lecture(v, s)
        for part in (0.5, 0.1, 0.9, 0.02):
            depart = time.time()
            l.lire(duree / 1000 * part, 4)
            d = l.verifier()
            dit(d is None, f"{chaine} {s['mode']} : saut à {part:.0%} en {time.time() - depart:.2f} s" + (f" : {d}" if d else ""))
            if part == 0.5:
                l.lire(duree / 1000 * part, 14)
                comparer(l, source_de(s["passage"]))
        l.oublie()
        # Demander plus loin que le direct, c'est demander le direct.
        depart = time.time()
        t = v.ouvre(chaine, seq, duree + 1_000_000, **choix).json
        dit(au_direct(t, depart, time.time()), f"{chaine} : au-delà du direct, ramené au direct")
        v.fin(t["jeton"])
        v.fin(s["jeton"])


def ensemble() -> None:
    """Deux personnes, un seul ffmpeg, et deux têtes dans la fenêtre."""
    a, b = Voisin(VOISINS[1]), Voisin(VOISINS[2])
    fil = Fil()
    premier = fil.attend("antenne")
    dit(premier is not None and [c["id"] for c in premier["chaines"]] == CHAINES, "le fil commence par l'antenne entière")
    attend_sans_ffmpeg(65)
    # À un endroit que personne n'a regardé : ailleurs, une passe déjà faite pourrait suffire, sans ffmpeg.
    en_cours = premier["chaines"][CHAINES.index("films")]["passages"][0]
    passe_ms = premier["maintenant_ms"] - en_cours["debut_ms"]
    # Sur un banc tout neuf, le film vient de commencer.
    time.sleep(max(0, 90 - passe_ms / 1000))
    ou = (en_cours["seq"], random.randrange(60_000, max(passe_ms, 90_000)))
    sa, sb = a.ouvre("films", *ou).json, b.ouvre("films", *ou).json
    dit(len(ffmpegs()) == 1, f"deux personnes sur le même programme, {len(ffmpegs())} ffmpeg")
    e = fil.attend("spectateurs", lambda d: d["chaine"] == "films" and d["spectateurs"] == 2)
    dit(e is not None, f"spectateurs annoncés : {e}")
    encore = a.ouvre("films", *ou).json
    time.sleep(1.5)
    n = next(c["spectateurs"] for c in a.antenne()["chaines"] if c["id"] == "films")
    dit(n == 2, f"la même personne deux fois ne compte qu'une fois ({n})")
    la, lb = Lecture(a, sa), Lecture(b, sb)
    la.lire(sa["position_ms"] / 1000, 6)
    lb.lire(sb["position_ms"] / 1000, 6)
    dit(la.verifier() is None and lb.verifier() is None, "les deux lisent juste")
    a.fin(encore["jeton"])
    a.fin(sa["jeton"])
    dit(len(ffmpegs()) == 1 and lb.segment(lb.fichiers[-1][0] + 1).statut == 200, "l'une part, l'autre continue")
    e = fil.attend("spectateurs", lambda d: d["chaine"] == "films" and d["spectateurs"] == 1)
    dit(e is not None, "le départ est annoncé")
    b.fin(sb["jeton"])
    dit(attend_sans_ffmpeg(3) is not None, "la dernière partie, plus de ffmpeg")
    ids = [i for _, i, _, _ in fil.recus]
    dit(ids == sorted(set(ids)), "numéros d'événements croissants")
    fil.ferme()


def fixes() -> None:
    """Une image par chaîne, prise en direct, tant qu'une page est ouverte."""
    fil = Fil(VOISINS[3])
    depart = time.time()
    for chaine in CHAINES:
        e = fil.attend("fixe", lambda d: d["chaine"] == chaine, delai=30)
        if not dit(e is not None, f"{chaine} : image fixe annoncée en {time.time() - depart:.1f} s"):
            continue
        garde("EvenementFixe", e)
        r = Voisin().lit(e["fixe"]["url"])
        f = tampon / "fixe.webp"
        f.write_bytes(r.corps)
        genre = commande("ffprobe", "-v", "error", "-show_entries", "stream=codec_name,width,height", "-of", "csv=p=0", str(f)).decode().strip()
        dit(r.statut == 200 and genre.startswith("webp") and r.entetes["content-type"] == "image/webp", f"{chaine} : {genre}, {len(r.corps) // 1024} Kio, couleur {e['fixe']['couleur']}")
    depart = time.time()
    time.sleep(42)
    fin = time.time()
    # Un film HDR est plus long à prendre, et le serveur se repose d'autant : le tour des dix chaînes dépasse alors un peu les vingt
    # secondes, et l'on n'en voit parfois pas deux entiers. On mesure donc l'attente entre deux images : une prise manquée la double.
    prises = {c: [q for q, _, n, d in fil.recus if n == "fixe" and d["chaine"] == c] for c in CHAINES}
    attentes = {c: round(max((b - a for a, b in zip(p, [*p[1:], fin])), default=fin - depart), 1) for c, p in prises.items()}
    dit(max(attentes.values()) < 25 and all(sum(q > depart for q in p) <= 3 for p in prises.values()),
        f"renouvelées toutes les vingt secondes, attente la plus longue : {attentes}")
    # L'image d'un programme s'en va avec lui : celui qui vient de commencer attend la sienne un tour au plus.
    sans = [c["id"] for c in Voisin().antenne()["chaines"] if not c["fixe"] and time.time() - c["passages"][0]["debut_ms"] / 1000 > 25]
    dit(not sans, f"présentes aussi dans /api/antenne{', sauf ' + ', '.join(sans) if sans else ''}")
    fil.ferme()


def pistes() -> None:
    """Choisir une autre langue, des sous-titres texte et un sous-titre incrusté, sur ce qui passe."""
    v = Voisin()
    vus = set()
    for c in v.antenne()["chaines"]:
        s = v.ouvre(c["id"]).json
        if "jeton" not in s:
            dit(False, f"{c['id']} : {s}")
            continue
        titre, source = c["id"], source_de(s["passage"])
        autres = [a for a in s["audios"] if a["index"] != s["audio"]]
        if autres and "audio" not in vus:
            vus.add("audio")
            n = v.ouvre(c["id"], s["passage"]["seq"], 300_000 if s["position_ms"] > 300_000 else 0, audio=autres[0]["index"]).json
            l = Lecture(v, n)
            l.lire(n["position_ms"] / 1000, 14)
            d = l.verifier()
            dit(d is None and n["audio"] == autres[0]["index"], f"{titre} : piste « {autres[0]['nom']} »" + (f" : {d}" if d else ""))
            comparer(l, source)
            l.oublie()
            v.fin(n["jeton"])
        for st in s["sous_titres"]:
            if st["genre"] == "texte" and st["url"] and "texte" not in vus:
                r = v.lit(st["url"])
                # Pas encore contrôlé : l'adresse est donnée d'avance, le site la redemandera.
                if r.statut == 404:
                    continue
                vus.add("texte")
                repliques = r.corps.decode().count(" --> ")
                dit(r.statut == 200 and r.corps.startswith(b"WEBVTT") and r.entetes["content-type"].startswith("text/vtt") and repliques > 0,
                    f"{titre} : sous-titre « {st['nom']} », {repliques} répliques")
                verifier_vtt(r.corps.decode(), source, st["index"])
                garde("Seance-sous-titres", s)
            if st["genre"] == "image" and "image" not in vus:
                vus.add("image")
                n = v.ouvre(c["id"], incruste=st["index"]).json
                dit(n.get("mode") == "repli" and n.get("incruste") == st["index"], f"{titre} : « {st['nom']} » incrusté")
                l = Lecture(v, n)
                l.lire(n["position_ms"] / 1000, 6)
                d = l.verifier()
                dit(d is None, f"{titre} : incrusté, instants justes" + (f" : {d}" if d else ""))
                l.oublie()
                v.fin(n["jeton"])
        v.fin(s["jeton"])
    note(f"trouvé à l'antenne : {sorted(vus)}")


def verifier_vtt(texte: str, source: dict, index: int) -> None:
    """Les répliques sont-elles à la même heure que dans le fichier ?"""
    piste = next(p for p in source["pistes"] if p["index"] == index)
    if piste["externe"]:
        return note("sous-titre externe : comparé au fichier voisin par les tests du paquet video")
    premiere = next(l for l in texte.splitlines() if " --> " in l).split(" --> ")[0]
    h, m, s = (["0"] + premiere.split(":"))[-3:]
    chez_nous = int(h) * 3600 + int(m) * 60 + float(s)
    p = json.loads(commande("ffprobe", "-v", "error", "-select_streams", str(index), "-read_intervals", f"%{chez_nous + 30:.0f}",
                            "-show_entries", "packet=pts_time", "-of", "json", source["chemin"]))["packets"]
    dit(bool(p) and abs(float(p[0]["pts_time"]) - chez_nous) < TOLERANCE_S, f"première réplique à {chez_nous:.3f} s, {p[0]['pts_time'] if p else '?'} dans le fichier")


def pause() -> None:
    """Une longue pause rend la passe ; à la reprise, une autre prend la suite sans trou ni répétition. Une chaîne par catégorie."""
    v = Voisin()
    ouvertes = []
    for c, choix in [(c, {}) for c in CATEGORIES] + [("films", {"qualite": "480", "codecs": []})]:
        r = v.ouvre(c, position_ms=0, **choix)
        if (r.statut, r.code) == (503, "complet"):
            converties = sum(l.ts for _, l in ouvertes)
            dit(converties >= CONVERSIONS_MAX, f"{c} : refusée, {converties} conversions en cours")
            continue
        l = Lecture(v, r.json)
        l.lire(0, 5)
        v.vie(l.jeton, 1000, True)
        ouvertes.append((c, l))
    time.sleep(28)
    dit(not ffmpegs(), f"{len(ouvertes)} séances en pause depuis 28 s : {len(ffmpegs())} ffmpeg")
    for c, l in ouvertes:
        attend_sans_ffmpeg(5)
        v.vie(l.jeton, 1000)
        # Ce que l'ancienne passe avait d'avance, puis ce qu'une neuve doit produire.
        neuve, i = None, 0
        while neuve is None and i < len(l.liste.segments):
            r = l.segment(i)
            i += 1
            if ffmpegs():
                neuve = i - 1
        l.lire(max(0, l.liste.segments[neuve][1] - 6), 12)
        d = l.verifier()
        dit(d is None, f"{c} {l.seance['mode']} : reprise au segment {neuve}, à {l.liste.segments[neuve][1]:.0f} s" + (f" : {d}" if d else ""))
        comparer(l, source_de(l.seance["passage"]))
        v.fin(l.jeton)
        l.oublie()


def zap() -> None:
    """Vingt ouvertures en dix secondes, chacune fermant la précédente : la dernière gagne, rien ne reste."""
    v = Voisin(VOISINS[4])
    avant = memoire()
    delais, statuts, dernier = [], [], None
    for i in range(20):
        depart = time.time()
        r = v.ouvre(CHAINES[i % 10])
        delais.append(time.time() - depart)
        statuts.append(r.statut)
        if dernier:
            v.fin(dernier["jeton"])
        dernier = r.json if r.statut == 201 else None
        time.sleep(max(0, 0.5 - (time.time() - depart)))
    dit(statuts == [201] * 20, f"vingt ouvertures : {sorted(set(statuts))}, médiane {statistics.median(delais):.2f} s, pire {max(delais):.2f} s, total {sum(delais):.1f} s")
    t = attend_sans_ffmpeg(1, sauf=1)
    dit(t is not None, f"une seule passe en vie, au bout de {t:.2f} s" if t is not None else f"encore {len(ffmpegs())} passes en vie au bout d'une seconde")

    # Le site annule aussi ses demandes : toutes lancées en même temps, plusieurs abandonnées en route.
    jetons, verrou = [], threading.Lock()

    def presse(i: int) -> None:
        time.sleep(i * 0.1)
        w = Voisin(VOISINS[4])
        r = w.ouvre(CHAINES[i % 10])
        with verrou:
            jetons.append((r.statut, r.json.get("jeton")))

    fils = [threading.Thread(target=presse, args=(i,)) for i in range(20)]
    for f in fils:
        f.start()
    for f in fils:
        f.join()
    if dernier:
        v.fin(dernier["jeton"])
    dit(all(s in (201, 503) for s, _ in jetons), f"vingt demandes entremêlées en deux secondes : {sorted(s for s, _ in jetons)}")
    dit(attend_sans_ffmpeg(1, sauf=10) is not None, f"une passe par chaîne au plus ({len(ffmpegs())})")
    for _, j in jetons:
        if j:
            v.fin(j)
    dit(attend_sans_ffmpeg(5) is not None, "tout fermé, plus de ffmpeg")
    note(f"mémoire (application, service) : {avant} puis {memoire()} Mio")


def coupures() -> None:
    """Des clients qui disparaissent sans prévenir, au milieu d'une demande."""
    v = Voisin(VOISINS[5])
    for i in range(12):
        s = v.ouvre(CHAINES[i % 10]).json
        if "liste" not in s:
            continue
        n = Liste(v.lit(s["liste"]).corps.decode())
        # Un segment loin devant : ffmpeg devra repartir, et la réponse n'est pas prête quand on raccroche.
        chemin = n.segments[len(n.segments) * (i % 7 + 1) // 9][0]
        p = socket.create_connection(PORTE)
        p.sendall(f"GET {chemin} HTTP/1.1\r\nHost: 127.0.0.1\r\nX-Essai-Adresse: {v.adresse}\r\n\r\n".encode())
        time.sleep(random.uniform(0, 0.3))
        # Ferme par RST, comme un téléphone qui perd le réseau.
        p.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("ii", 1, 0))
        p.close()
    fils = [Fil(VOISINS[i % 9]) for i in range(30)]
    time.sleep(1)
    for f in fils:
        f.ferme()
    r = Voisin().lit("/api/health")
    dit(r.statut == 200, "toujours debout après douze coupures et trente pages fermées")
    note(f"{len(ffmpegs())} ffmpeg encore en vie")
    t = attend_sans_ffmpeg(75)
    dit(t is not None and t <= 66, f"sans un mot de personne, plus aucun ffmpeg au bout de {t and round(t)} s")
    dit(Voisin(vers=APPLI).lit("/api/status").json["pages_ouvertes"] == 0, "aucune page fantôme")


def charge() -> None:
    """Un foyer nombreux : neuf personnes, chacune sur sa chaîne, pendant quarante secondes."""
    erreurs, attentes, convertis, refuses = [], [], [], []

    def regarde(i: int) -> None:
        w = Voisin(VOISINS[i])
        try:
            r = w.ouvre(CHAINES[i % 10])
            if (r.statut, r.code) == (503, "complet"):
                refuses.append(next(c["passages"][0] for c in w.antenne()["chaines"] if c["id"] == CHAINES[i % 10]))
                return
            assert r.statut == 201, (r.statut, r.corps)
            s = r.json
            if s["mode"] == "repli":
                convertis.append(s["passage"])
            l = Lecture(w, s)
            k = l.liste.rang(s["position_ms"] / 1000)
            fin = time.time() + 40
            joue = l.liste.segments[k][1]
            horloge = time.time()
            while time.time() < fin and k < len(l.liste.segments):
                t = time.time()
                r = l.segment(k)
                attentes.append(time.time() - t)
                if r.statut != 200:
                    erreurs.append((CHAINES[i % 10], r.statut))
                k += 1
                # Trente secondes d'avance, comme hls.js.
                avance = l.liste.segments[k - 1][2] - joue - (time.time() - horloge)
                if avance > 30:
                    time.sleep(min(avance - 30, 5))
            w.fin(s["jeton"])
        except (AssertionError, KeyError) as e:
            erreurs.append((CHAINES[i % 10], repr(e)[:200]))

    fil = Fil()
    tetes = [threading.Thread(target=regarde, args=(i,)) for i in range(9)]
    for t in tetes:
        t.start()
    pics = []
    while any(t.is_alive() for t in tetes):
        pics.append((*memoire(), len(ffmpegs())))
        time.sleep(1)
    fil.ferme()
    dit(not erreurs and bool(attentes), f"{9 - len(refuses)} spectateurs, {len(attentes)} segments, erreurs : {erreurs[:5]}")
    for p in refuses:
        prise = len(convertis) >= CONVERSIONS_MAX or (est_hdr(p) and any(est_hdr(c) for c in convertis))
        dit(prise, f"{p['chaine']} : refusée, {len(convertis)} conversions en cours" + (", déjà un film HDR" if est_hdr(p) else ""))
    note(f"attente d'un segment : médiane {statistics.median(attentes) * 1000:.0f} ms, pire {max(attentes):.2f} s")
    note(f"pics : application {max(p[0] for p in pics)} Mio, service {max(p[1] for p in pics)} Mio, {max(p[2] for p in pics)} passes")


def mort() -> None:
    """L'application tuée en pleine lecture : elle revient, sans restes, avec la même grille."""
    v = Voisin()
    avant = v.antenne()
    seances = [v.ouvre(c).json for c in CHAINES[:3]]
    fil = Fil()
    fil.attend("antenne")
    orphelins = ffmpegs()
    dossiers = sorted(p.name for p in (CACHE / "flux").iterdir())
    pid = commande("systemctl", "show", UNITE, "-p", "MainPID", "--value").decode().strip()
    os.kill(int(pid), 9)
    depart = time.time()
    # Une demande faite pendant l'absence patiente à la porte au lieu d'échouer.
    r = v.lit("/api/health")
    dit(r.statut in (200, 503), f"première réponse à travers la porte {time.time() - depart:.2f} s après la mort : {r.statut}")
    while v.lit("/api/health").statut != 200 and time.time() - depart < 30:
        time.sleep(0.05)
    dit(time.time() - depart < 10, f"de nouveau saine après {time.time() - depart:.2f} s")
    dit(not any(Path(f"/proc/{p}").exists() for p in orphelins), f"ses {len(orphelins)} ffmpeg sont morts avec elle")
    restes = sorted(p.name for p in (CACHE / "flux").iterdir())
    dit(bool(dossiers) and restes == [], f"dossiers de passes : {dossiers} avant, {restes} après")
    apres = v.antenne()
    memes = all([(p["seq"], p["debut_ms"], p["titre"]) for p in x["passages"][:11]] == [(p["seq"], p["debut_ms"], p["titre"]) for p in y["passages"][:11]]
                for x, y in zip(avant["chaines"], apres["chaines"]))
    dit(memes, "la grille n'a pas bougé d'une milliseconde")
    dit(apres["version"] > avant["version"], "les numéros d'événements continuent de monter")
    fil.join(5)
    dit(not fil.is_alive(), "le fil d'événements a été coupé net, le site peut se rebrancher")
    dit(v.vie(seances[0]["jeton"], 0).statut == 404, "l'ancienne séance est perdue")
    depart = time.time()
    s = v.ouvre(CHAINES[0], seances[0]["passage"]["seq"], seances[0]["position_ms"]).json
    l = Lecture(v, s)
    l.lire(s["position_ms"] / 1000, 6)
    dit(l.verifier() is None and s["position_ms"] == seances[0]["position_ms"], f"rouverte au même endroit en {time.time() - depart:.2f} s")
    v.fin(s["jeton"])


def changement() -> None:
    """Un vrai changement de programme : le suivant ouvert d'avance, l'annonce à l'heure, l'ancien gardé."""
    v = Voisin()
    c = min(v.antenne()["chaines"], key=lambda c: c["passages"][0]["fin_ms"])
    ici, suivant = c["passages"][:2]
    attente = ici["fin_ms"] / 1000 - time.time()
    note(f"{c['id']} : « {ici['titre']} » finit dans {attente:.0f} s, puis « {suivant['titre']} »")
    fil = Fil()
    if attente > 45:
        time.sleep(attente - 45)
        r = v.ouvre(c["id"], suivant["seq"], 0)
        dit((r.statut, r.code) == (409, "pas_encore"), f"le suivant, 45 s avant : {r.statut} {r.code}")
    time.sleep(max(0, ici["fin_ms"] / 1000 - time.time() - 29))
    s = v.ouvre(c["id"]).json
    r = v.ouvre(c["id"], suivant["seq"], 0)
    if not dit(r.statut == 201 and r.json["position_ms"] == 0 and r.json["passage"]["seq"] == suivant["seq"], f"le suivant, 29 s avant : {r.statut}"):
        return note(r.corps.decode())
    n = r.json
    l = Lecture(v, n)
    l.lire(0, 6)
    dit(l.verifier() is None, "son début est prêt avant l'heure")
    ancien = Lecture(v, s)
    ancien.lire(max(0, ancien.liste.fin - 8), 8)
    d = ancien.verifier()
    dit(d is None, "la fin de l'ancien se lit jusqu'au bout" + (f" : {d}" if d else ""))
    e = fil.attend("chaine", lambda d: d["id"] == c["id"] and d["passages"][0]["seq"] == suivant["seq"], delai=60)
    if dit(e is not None, "le changement est annoncé"):
        garde("EvenementChaine", e)
        quand = next(q for q, _, nom, d in fil.recus if nom == "chaine" and d["passages"][0]["seq"] == suivant["seq"] and d["id"] == c["id"])
        dit(abs(quand * 1000 - ici["fin_ms"]) < 250, f"à {quand * 1000 - ici['fin_ms']:+.0f} ms de l'heure prévue")
        dit(len(e["passages"]) == 12 and e["fixe"] is None, "douze programmes, et plus d'image de l'ancien")
    r = v.lit(l.liste.segments[l.fichiers[-1][0] + 1][0])
    dit(r.statut == 200, "la séance du suivant continue sans coupure")
    r = v.ouvre(c["id"], ici["seq"], None)
    dit((r.statut, r.code) == (400, "invalide"), f"le direct d'un programme fini : {r.statut} {r.code}")
    r = v.ouvre(c["id"], ici["seq"], 60_000)
    dit(r.statut == 201 and r.json["position_ms"] == 60_000, "un programme fini se revoit depuis où l'on veut")
    for j in (s, n, r.json):
        v.fin(j["jeton"])
    fil.ferme()


def catalogue() -> None:
    """Tous les titres déjà examinés, au début, au tiers et vers la fin (un quart d'heure : seulement si on le nomme).

    Chacun prend un moment, dans la base d'essai, la place d'un programme passé."""
    v = Voisin()
    place = "chaine = 'dessins-animes' and seq = 0"
    avant = en_base(f"select item from programmes where {place}")
    lectures = replis = refusees = 0
    try:
        for ligne in en_base("select id, chemin from fiches where present = 1 and source is not null order by md5(id)").splitlines():
            item, chemin = ligne.split("|", 1)
            en_base(f"update programmes set item = '{item}' where {place}")
            duree = 0
            for part in (0, 0.35, 0.8):
                r = v.ouvre("dessins-animes", 0, int(duree * part))
                if r.statut != 201:
                    refusees += 1
                    dit(False, f"{chemin} : {r.statut} {r.code}")
                    break
                s = r.json
                duree = s["duree_ms"]
                lectures += 1
                l = Lecture(v, s)
                try:
                    l.lire(s["position_ms"] / 1000, 20)
                    d = l.verifier()
                except AssertionError as e:
                    d = f"refus en route, {e}"
                if d:
                    dit(False, f"{chemin}, {s['mode']}, à {s['position_ms'] // 1000} s : {d}")
                v.fin(s["jeton"])
                l.oublie()
                if s["mode"] == "repli":
                    replis += 1
    finally:
        en_base(f"update programmes set item = '{avant}' where {place}")
    dit(refusees == 0, f"{lectures} lectures, dont {replis} converties")


SCENARIOS = [lectures, refus, direct, allers_retours, ensemble, fixes, pistes, pause, zap, charge, coupures, mort, changement]


def partie_en_cours() -> bool:
    """Quelqu'un joue-t-il sur la machine ? L'application se fait alors petite, et ces essais le gêneraient."""
    salles = next((l.partition("=")[2].strip("\"' ") for l in REGLAGES.read_text().splitlines() if l.startswith("SALLES=")), "")
    if not salles:
        return False
    with urllib.request.urlopen(salles, timeout=5) as r:
        return any(salle["ouverte"] for salle in json.load(r))


def principal() -> int:
    if partie_en_cours():
        print("Une partie est en cours : rien n'est lancé, recommencer quand elle sera finie.")
        return 2
    noms = sys.argv[1:] or [s.__name__ for s in SCENARIOS]
    for s in [*SCENARIOS, catalogue]:
        if s.__name__ not in noms:
            continue
        print(f"== {s.__name__} : {(s.__doc__ or '').splitlines()[0]}", flush=True)
        try:
            s()
        except Exception as e:  # noqa: BLE001 : un scénario cassé ne doit pas cacher les suivants
            dit(False, f"{s.__name__} interrompu : {type(e).__name__} {str(e)[:300]}")
            # Ses séances encore ouvertes fausseraient les suivants. Sans nouvelles, elles s'éteignent en une minute.
            attend_sans_ffmpeg(75)
    subprocess.run(["rm", "-rf", str(tampon)], check=False)
    print(f"{rates} raté(s)" if rates else "Tout est bon.")
    return 1 if rates else 0


if __name__ == "__main__":
    sys.exit(principal())
