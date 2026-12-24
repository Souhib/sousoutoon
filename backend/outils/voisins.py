"""Un tailscaled d'essai : neuf voisins inventés, et le vrai pour toutes les autres adresses.

    python3 -I voisins.py <socket à créer>

Pour compter des spectateurs, il en faut plusieurs.
"""

import json
import os
import re
import socket
import socketserver
import sys

VRAI = "/run/tailscale/tailscaled.sock"
PRENOMS = ["Awa", "Bilal", "Chloé", "Driss", "Emna", "Farid", "Gaëlle", "Hédi", "Inès"]


class Relais(socketserver.StreamRequestHandler):
    def handle(self) -> None:
        requete = b""
        while b"\r\n\r\n" not in requete and (morceau := self.connection.recv(4096)):
            requete += morceau
        if voisin := re.match(rb"GET /localapi/v0/whois\?addr=100\.64\.0\.([1-9])%3A0 ", requete):
            n = int(voisin[1])
            corps = json.dumps({
                "Node": {"Tags": None},
                "UserProfile": {"ID": n, "LoginName": f"voisin{n}@essai.invalid", "DisplayName": f"{PRENOMS[n - 1]} Essai"},
            }).encode()
            self.wfile.write(b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: %d\r\nConnection: close\r\n\r\n" % len(corps) + corps)
            return
        with socket.socket(socket.AF_UNIX) as vrai:
            vrai.settimeout(5)
            vrai.connect(VRAI)
            vrai.sendall(requete)
            while morceau := vrai.recv(65536):
                self.wfile.write(morceau)


class Serveur(socketserver.ThreadingUnixStreamServer):
    daemon_threads = True


chemin = sys.argv[1]
if os.path.exists(chemin):
    os.unlink(chemin)
Serveur(chemin, Relais).serve_forever()
