"""Séries : la nuit, le vent et les paliers, à la gouache."""

import random

from oeuvre import Oeuvre
from trait import (
    CHAUX, ENCRE, bandes, bloc, etoiles, faisceau, flou, forme, fuseau, groupe, halo, le_long, lettres, ligne, lisse,
    nuage, ovale, poly, titre,
)  # fmt: skip

# ------------------------------------------------------------------ Les Vampires (Louis Feuillade, 1915)
ZINC = ("#33566e", "#142b3d")


def tour(x, y, k):
    """La grande dame de fer, au loin."""
    s = [
        "M-70 0Q-24-110-9-330L-4-380H4L9-330Q24-110 70 0H44Q24-52 0-54T-44 0Z",
        "M-34-104H34V-90H-34ZM-19-196H19V-184H-19Z",
    ]
    return groupe(*(forme(d, "#1f4358") for d in s), t=f"translate({x} {y}) scale({k})")


def monte_en_l_air(x, y, k=1.0):
    """En collant noir, sur le faîte, une main sur la cheminée."""
    noir = "#070d13"
    return groupe(
        forme(fuseau([(4, -150), (34, -84), (20, -4)], 44, 28, 15), noir),
        forme(fuseau([(-4, -152), (-28, -78), (-62, -2)], 46, 30, 15), noir),
        forme(lisse([(8, -8), (44, -4), (44, 4), (6, 5)]), noir),
        forme(lisse([(-70, -8), (-32, -2), (-34, 5), (-74, 5)]), noir),
        forme(fuseau([(0, -262), (-6, -206), (2, -146)], 50, 36, 48), noir),
        forme(fuseau([(14, -250), (58, -232), (104, -258)], 22, 15, 10), noir),
        forme(fuseau([(-14, -250), (-46, -208), (-18, -170)], 22, 15, 10), noir),
        forme(fuseau([(2, -282), (0, -256)], 20, 24), noir),
        forme(ovale(6, -300, 21, 25, 8), noir),
        *(forme(fuseau([(a, -304), (a + 9, -306)], 2, 6, 2), "#f5e6b4") for a in (6, 19)),
        t=f"translate({x} {y}) scale({k})",
    )


def cheminee(x, y, l, h, pots=3):
    return groupe(
        forme(bloc(0, -h, l, h), "#5b3f3c", ("#1b1a25", "d", 0.95), ("#1b1a25", "b", 0.6)),
        forme(bloc(-8, -h - 14, l + 16, 18), "#74514a", ("#1b1a25", "d", 0.9)),
        *(forme(f"M{8 + i * (l - 16) / pots:.0f}-{h + 14}l5-44h{l / pots - 22:.0f}l5 44z", "#9b5a42", ("#1b1a25", "d", 0.95)) for i in range(pots)),
        t=f"translate({x} {y})",
    )  # fmt: skip


def lucarne(x, y, k=1.0, allumee=True):
    vitre = "#ffcf70" if allumee else "#17303f"
    return groupe(
        halo(0, 20, 210, "#ffcf70", 0.5) if allumee else "",
        forme("M-64 96V-10Q-60-64 0-70Q60-64 64-10V96Z", "#284a60", (ZINC[1], "d", 0.9)),
        forme(
            "M-42 92V-6Q-40-42 0-46Q40-42 42-6V92Z", vitre, ("#e07b34", "b", 0.7) if allumee else (ZINC[1], "b", 0.6)
        ),
        ligne("M0-44V92M-42 26H42", "#132838", 7),
        t=f"translate({x} {y}) scale({k})",
    )


def toits(decale=0):
    """Des combles de zinc, à joints debout."""
    s = [
        forme("M-40 940V690L70 560H470L560 690V940Z", ZINC[0], (ZINC[1], "b", 0.95, 0.9), (ZINC[1], "d", 0.6, 0.6)),
        *(ligne(poly([(70 + i * 50, 562), (-40 + i * 74, 940)], ferme=False), "#1d3d52", 5) for i in range(9)),
        ligne("M66 560H474", "#86a8b6", 9),
    ]
    return groupe(*s, t=f"translate({decale} 0)")


def vampires(plan):
    r = random.Random(2)
    loin = "M-40 700" + "".join(f"H{x}V{700 - r.randint(10, 74)}" for x in range(-10, 1660, 46)) + "V940H-40Z"
    return "".join(
        [
            bandes(["#0b1c2b", "#10293b", "#17394e", "#1f4b61", "#2a5e70"], -40, 720, graine=4),
            etoiles(70, (0, 0, 1600, 420), graine=8),
            halo(600, 330, 480, "#f3e7bd", 0.5),
            forme(ovale(600, 330, 186), "#f3e7bd", ("#9fb2a0", "bd", 0.7, 0.8)),
            *(forme(ovale(a, b, c, c * 0.8, 15), "#dcd3ab") for a, b, c in ((540, 270, 26), (660, 390, 34), (560, 410, 16), (690, 280, 15))),
            forme("M300 420Q420 384 520 408T760 392T940 420Q800 446 620 434T300 420Z", "#17394e", opacity=0.85),
            tour(1240, 706, 1.05),
            forme(loin, "#122c3e"),
            *(forme(bloc(x, y, 9, 12), "#ffcf70") for x, y in ((60, 720), (210, 700), (420, 716), (860, 704), (1010, 712), (1130, 700), (1330, 716), (1500, 704))),
            toits(-330),
            groupe(toits(), t="translate(1180 -30) scale(1.06 1)"),
            cheminee(1330, 540, 150, 170, 4),
            lucarne(1490, 650, 1.0, False),
            forme("M240 940L430 640H1050L1230 940Z", ZINC[0], (ZINC[1], "b", 0.95, 0.9), (ZINC[1], "g", 0.5, 0.5)),
            *(ligne(poly([(440 + i * 60, 642), (260 + i * 96, 940)], ferme=False), "#1d3d52", 6) for i in range(11)),
            ligne("M424 640H1056", "#a9c3c6", 11),
            lucarne(900, 760, 1.15),
            cheminee(704, 654, 128, 206, 3),
            *(nuage(a, b, c, "#4b6f7e", ("#17394e", "b", 0.7), graine=i, ventre=0.4, opacity=0.8) for i, (a, b, c) in enumerate(((760, 384, 90), (800, 330, 130), (880, 270, 190)))),
            monte_en_l_air(604, 636, 0.98),
            # le chat du quartier regarde ailleurs
            groupe(forme("M-26 0Q-34-44-10-52L-14-74L-2-62H8L18-74L18-50Q30-30 24 0Z", "#070d13"), ligne([(22, -6), (52, -10), (58, -44)], "#070d13", 7), t="translate(1000 636)"),
        ]
    )  # fmt: skip


def affiche_vampires():
    return "".join(
        [
            bandes(["#0b1c2b", "#10293b", "#17394e", "#1f4b61"], -40, 900, l=800, graine=4),
            etoiles(60, (0, 0, 800, 600)),
            halo(400, 420, 470, "#f3e7bd", 0.5),
            forme(ovale(400, 420, 270), "#f3e7bd", ("#9fb2a0", "bd", 0.7, 0.8)),
            *(
                forme(ovale(a, b, c, c * 0.8, 15), "#dcd3ab")
                for a, b, c in ((290, 330, 34), (520, 520, 44), (300, 560, 20), (560, 320, 20))
            ),
            forme("M-40 1240L160 860H760L860 1100V1240Z", ZINC[0], (ZINC[1], "b", 0.95, 0.9)),
            *(ligne(poly([(180 + i * 70, 862), (20 + i * 106, 1240)], ferme=False), "#1d3d52", 7) for i in range(9)),
            ligne("M154 860H770", "#a9c3c6", 12),
            cheminee(486, 872, 150, 260, 3),
            monte_en_l_air(364, 856, 1.36),
            forme(bloc(-40, 916, 900, 330), "#8c2f26"),
            titre(["LES", "VAMPIRES"], "#f3e7bd", bas=1138, maxi=138, serre=0.78),
        ]
    )


# ------------------------------------------------------------------ Palier 4 (inventé)
def porte(x, couleur, fonce, numero, ouverte=False):
    s = [
        forme(bloc(x - 16, 236, 252, 464), "#d9bd8a", ("#8d6a3f", "d", 0.8)),
        forme(
            bloc(x, 252, 220, 448),
            "#ffd98a" if ouverte else couleur,
            ("#e6883d", "b", 0.7) if ouverte else (fonce, "b", 0.8),
        ),
    ]
    if not ouverte:
        for a, b, l, h in ((24, 24, 78, 170), (118, 24, 78, 170), (24, 226, 78, 190), (118, 226, 78, 190)):
            s.append(forme(bloc(x + a, 252 + b, l, h), couleur, (fonce, "h", 0.9, 0.5), trait=(fonce, 4)))
        s += [
            forme(ovale(x + 196, 486, 10), "#f2d694", ("#6b4a1c", "b", 0.9)),
            forme(ovale(x + 110, 352, 7), "#17110e", trait=("#f2d694", 4)),
        ]
    s.append(forme(bloc(x + 82, 188, 56, 38, 6), CHAUX, trait=(fonce, 4)))
    s.append(lettres(str(numero), x + 110, 218, 34, fonce))
    return "".join(s)


def voisine(x, y):
    """Mme Ortega a entendu du bruit : lunettes, bigoudis, et le café à la main."""
    peau = "#d99a6c"
    return groupe(
        forme(lisse([(-70, 350), (-84, 150), (-60, 66), (0, 40), (62, 66), (84, 150), (74, 350)]), "#b04a6b", ("#5e1f3f", "b", 0.9, 0.9)),
        ligne([(0, 60), (-14, 160), (-10, 340)], "#e9a2b4", 8),
        *(forme(ovale(a, b, 9), "#e9a2b4") for a, b in ((-52, 120), (42, 130), (-46, 220), (50, 226), (-40, 310), (30, 300))),
        forme(fuseau([(0, 10), (0, 58)], 40, 46), "#b87a50"),
        forme(lisse([(-54, -44), (-46, 4), (0, 34), (46, 4), (54, -44), (34, -86), (-34, -86)]), peau, ("#8f5434", "b", 0.7, 0.6)),
        forme(lisse([(-60, -40), (-66, -86), (-30, -118), (30, -118), (66, -86), (60, -40), (40, -72), (-30, -76)]), "#5a3a55"),
        *(forme(fuseau([(a - 17, b), (a + 17, b)], 25, 27, 25), "#f3a24a", trait=("#8c3426", 3)) for a, b in ((-46, -92), (0, -114), (46, -92))),
        *(forme(ovale(a, -30, 22), "#fffaf0", trait=(ENCRE, 6)) + forme(ovale(a + 7, -28, 7), ENCRE) for a in (-25, 25)),
        ligne([(-6, -32), (6, -32)], ENCRE, 5),
        forme(lisse([(-2, -20), (8, -2), (-8, 0)]), "#b87a50"),
        ligne([(-14, 14), (0, 9), (14, 15)], "#7a2640", 6),
        forme(fuseau([(66, 110), (112, 158), (92, 96)], 34, 30, 22), "#b04a6b", ("#5e1f3f", "b", 0.8)),
        forme("M72 44H122L114 96H80Z", CHAUX, ("#b9a98a", "d", 0.8)),
        ligne([(74, 56), (54, 66), (80, 84)], CHAUX, 7),
        *(ligne([(a, 34), (a - 8, 18), (a + 6, 2), (a - 4, -16)], "#fff6e0", 6, opacity=0.8) for a in (88, 106)),
        t=f"translate({x} {y})",
    )  # fmt: skip


def chat(x, y, k=1.0, couleur="#e0863a", raies="#a4501f"):
    return groupe(
        ligne([(44, -10), (104, -12), (132, -52), (116, -104)], couleur, 17),
        forme(
            lisse([(-52, 0), (-46, -60), (-26, -104), (18, -104), (46, -56), (54, 0)]), couleur, (raies, "d", 0.8, 0.8)
        ),
        forme(poly([(-46, -124), (-44, -182), (-12, -154), (18, -154), (46, -184), (50, -124)]), couleur),
        forme(ovale(2, -124, 50, 40), couleur, (raies, "b", 0.6, 0.6)),
        *(ligne([(a, -160), (a, -146)], raies, 6) for a in (-10, 2, 14)),
        *(forme(ovale(a, -124, 9, 11), "#f6ead3") + forme(ovale(a, -124, 3, 9), ENCRE) for a in (-17, 21)),
        forme("M-5-108h14l-7 8z", "#7a2640"),
        ligne([(2, -100), (-6, -94), (-14, -97)], raies, 4) + ligne([(2, -100), (10, -94), (18, -97)], raies, 4),
        *(ligne([(-32 * s + 2, -106), (-66 * s + 2, -112 + 8 * i)], "#f6ead3", 3) for s in (1, -1) for i in (0, 1, 2)),
        t=f"translate({x} {y}) scale({k})",
    )


def velo(x, y, k=1.0):
    return groupe(
        *(ligne(ovale(a, 0, 66), "#23282b", 9) + ligne(ovale(a, 0, 10), "#23282b", 5) for a in (-92, 92)),
        *(
            ligne(f"M{a} -62V62M{a - 62} 0H{a + 62}M{a - 44}-44L{a + 44} 44M{a + 44}-44L{a - 44} 44", "#8f8a80", 2)
            for a in (-92, 92)
        ),
        ligne("M-92 0L-40-92H56L-4 0H-92M-4 0L-46-112M92 0L50-116", "#255580", 11),
        ligne("M-66-116H-24", ENCRE, 13),
        ligne("M50-116L44-134H76Q92-132 88-116", "#23282b", 8),
        t=f"translate({x} {y}) scale({k})",
    )


def carreaux(y0, y1, c1, c2):
    """Un sol à damier qui file vers le mur."""
    s = [forme(bloc(-40, y0, 1700, y1 - y0 + 60), c1)]
    rangs = [y0 + (y1 - y0) * (t / 4) ** 1.5 for t in range(5)]
    for i, (a, b) in enumerate(zip(rangs, rangs[1:])):
        for j in range(-14, 15):
            if (i + j) % 2:
                f = lambda u, v: 800 + (u * 118) * (1 + 0.55 * (v - y0) / (y1 - y0))  # noqa: E731
                s.append(forme(poly([(f(j, a), a), (f(j + 1, a), a), (f(j + 1, b), b), (f(j, b), b)]), c2))
    return "".join(s)


def palier(plan):
    return "".join(
        [
            forme(bloc(-40, -40, 1700, 760), "#f0dcae", ("#c99f63", "h", 0.8, 0.5)),
            forme(bloc(-40, 420, 1700, 284), "#a8412f", ("#5e1d1d", "b", 0.8)),
            forme(bloc(-40, 408, 1700, 14), "#2f5d49"),
            halo(715, 170, 640, "#fff0b8", 0.6),
            lettres("4", 520, 380, 330, "#d9a94e", opacity=0.75),
            carreaux(700, 940, "#ead9b4", "#3f3a3f"),
            forme(bloc(-40, 690, 1700, 14), "#4a1a1a"),
            porte(280, "#d99a2b", "#7a4412", 10),
            porte(640, "#2f7a5c", "#12382f", 11, ouverte=True),
            groupe(groupe(voisine(0, 0), t="translate(734 420) scale(-1 1)"), dans=bloc(640, 252, 220, 448)),
            forme("M812 252L900 282V742L812 700Z", "#2f7a5c", ("#12382f", "d", 0.9, 0.9)),
            forme(ovale(884, 512, 8, 11), "#f2d694"),
            porte(1010, "#2f6a94", "#123049", 12),
            # l'escalier du cinquième
            *(forme(poly([(1310 + i * 46, 700 - i * 52), (1640, 700 - i * 52), (1640, 648 - i * 52), (1310 + i * 46, 648 - i * 52)]), "#d8c39a" if i % 2 else "#c9b084", ("#6d4a2b", "b", 0.7)) for i in range(8)),
            *(ligne(poly([(1330 + i * 46, 646 - i * 52), (1330 + i * 46, 520 - i * 52)], ferme=False), "#23282b", 7) for i in range(8)),
            ligne([(1296, 520), (1330, 512), (1520, 296), (1660, 140)], "#7a3f22", 20),
            forme(bloc(1284, 500, 26, 206, 6), "#7a3f22", ("#3b1a10", "d", 0.9)),
            forme(ovale(1297, 490, 22), "#d9a94e", ("#7a4412", "b", 0.9)),
            velo(120, 700, 1.15),
            # les paillassons ; une clé dépasse
            *(forme(poly([(x + 10, 726), (x + 210, 726), (x + 226, 768), (x - 6, 768)]), c, ("#4a2a16", "b", 0.8)) for x, c in ((280, "#b98046"), (1010, "#6d8a5a"))),
            ligne("M470 772h34m-10 0v10m-10-10v8", "#f2d694", 7) + ligne(ovale(462, 772, 9), "#f2d694", 6),
            chat(1180, 772, 0.92),
            # la plante du 11
            forme("M912 700L922 640H986L996 700Z", "#b5552f", ("#5e2214", "d", 0.9)),
            *(forme(fuseau([(954, 640), (954 + a * 0.4, 640 + b * 0.55), (954 + a, 640 + b)], 6, 22, 2), "#3f7d4d", ("#1f4034", "b", 0.7)) for a, b in ((-62, -70), (-30, -132), (6, -160), (40, -120), (58, -60))),
            # l'ampoule du palier
            ligne("M715-40V96", "#23282b", 5),
            forme(bloc(703, 92, 24, 26, 4), "#23282b"),
            forme(lisse([(703, 118), (690, 146), (715, 172), (740, 146), (727, 118)]), "#fff6cf"),
        ]
    )  # fmt: skip


def affiche_palier():
    return "".join(
        [
            forme(bloc(-40, -40, 900, 1000), "#f0dcae", ("#c99f63", "h", 0.8, 0.4)),
            forme(bloc(-40, 560, 900, 400), "#a8412f", ("#5e1d1d", "b", 0.8)),
            forme(bloc(-40, 546, 900, 16), "#2f5d49"),
            groupe(porte(640, "#2f7a5c", "#12382f", 11, ouverte=True), groupe(voisine(738, 440), dans=bloc(640, 252, 220, 448)),
                   forme("M860 252L974 290V770L860 700Z", "#2f7a5c", ("#12382f", "d", 0.9, 0.9)), forme(ovale(952, 530, 9, 12), "#f2d694"), t="translate(-650 -70) scale(1.36)"),
            forme(bloc(-40, 880, 900, 90), "#ead9b4"),
            chat(180, 930, 1.3),
            forme(bloc(-40, 940, 900, 300), "#2f5d49"),
            titre(["PALIER 4"], "#ffd98a", bas=1106, maxi=230),
        ]
    )  # fmt: skip


# ------------------------------------------------------------------ Sirocco (inventé)
def palmier(x, y, h, vent=1.0, k=1.0):
    haut = (vent * 0.34 * h, -h)
    s = [forme(fuseau([(0, 0), (vent * 0.05 * h, -h * 0.4), haut], 34, 24, 17), "#5b3826", ("#2a1512", "g", 0.9))]
    for a, b, c in (
        (-0.10, -0.24, 0.30),
        (0.06, -0.26, 0.50),
        (0.22, -0.20, 0.62),
        (0.26, -0.06, 0.66),
        (0.24, 0.08, 0.58),
        (0.14, 0.18, 0.42),
        (-0.12, -0.12, 0.10),
    ):
        p = [haut, (haut[0] + a * h, haut[1] + b * h), (haut[0] + c * h, haut[1] + (b * 1.0 + 0.16) * h)]
        s.append(forme(fuseau(p, 6, 0.11 * h, 1), "#2f4a34", ("#14241f", "b", 0.9)))
    return groupe(*s, t=f"translate({x} {y}) scale({k})")


def maison(x, y, l, h, dome=False, porte_=None, fenetres=()):
    ombre_ = ("#a8603f", "d", 0.85, 0.75)
    s = []
    if dome:
        s.append(forme(f"M{l * 0.16} {-h}A{l * 0.34} {l * 0.36} 0 0 1 {l * 0.84} {-h}Z", "#fbe9c8", ombre_))
    s.append(forme(bloc(0, -h, l, h), "#fbe9c8", ombre_))
    if porte_:
        s += [
            forme(f"M{porte_ - 32} 0V-84A32 34 0 0 1 {porte_ + 32}-84V0Z", "#1f6fa0", ("#0d2c4a", "b", 0.8)),
            *(forme(ovale(porte_ + a, b, 3), "#f2d694") for a in (-16, 0, 16) for b in (-24, -48, -72)),
        ]
    for a, b in fenetres:
        s += [
            forme(bloc(a, -b, 34, 46), "#1f6fa0", ("#0d2c4a", "b", 0.8)),
            ligne(f"M{a + 11}-{b}v46M{a + 23}-{b}v46", "#0d2c4a", 3),
        ]
    return groupe(*s, t=f"translate({x} {y})")


def homme_a_la_valise(x, y, k=1.0):
    n = "#2a1a20"
    return groupe(
        forme(poly([(-20, -6), (40, -6), (620, 74), (470, 84)]), "#7a3524", opacity=0.45),
        forme(fuseau([(-10, -130), (-22, -64), (-30, 0)], 38, 30, 22), n),
        forme(fuseau([(14, -130), (30, -64), (34, 0)], 38, 30, 22), n),
        forme(
            lisse(
                [
                    (-40, -110),
                    (-44, -216),
                    (-18, -258),
                    (24, -258),
                    (46, -216),
                    (60, -128),
                    (128, -96),
                    (56, -92),
                    (0, -96),
                ]
            ),
            "#8a5a3b",
            ("#2a1a20", "d", 0.9, 0.9),
        ),
        forme(fuseau([(-30, -236), (-54, -180), (-56, -116)], 32, 26, 18), "#8a5a3b", ("#2a1a20", "g", 0.9)),
        forme(bloc(-104, -112, 84, 60, 6), "#b4492f", ("#4a150f", "b", 0.9), trait=("#4a150f", 4)),
        ligne("M-78-112v-10h30v10", "#4a150f", 6),
        forme(ovale(2, -282, 21, 25), "#7a4a30"),
        forme(lisse([(-46, -292), (0, -304), (46, -290), (0, -284)]), n),
        forme("M-25-296Q-28-336 0-332Q26-336 26-296Z", n),
        forme(fuseau([(8, -254), (60, -262), (120, -240)], 12, 14, 3), "#b4492f"),
        t=f"translate({x} {y}) scale({k})",
    )


def sirocco(plan):
    r = random.Random(5)
    vent = "".join(
        ligne([(x, y), (x + 110, y - 8), (x + 240, y + 4)], "#fbdca0", r.choice((3, 4, 6)), opacity=0.55)
        for x, y in ((r.uniform(-60, 1500), r.uniform(60, 860)) for _ in range(34))
    )
    return "".join(
        [
            bandes(["#d9713a", "#e58a44", "#eda354", "#f3bb68", "#f8d083"], -40, 640, creux=30, graine=12),
            forme(ovale(1120, 250, 112), "#fbe7b0", ("#f0a24c", "b", 0.8)),
            forme("M-40 640Q240 560 520 610T1100 596T1640 620V940H-40Z", "#d08048", ("#a4502f", "b", 0.7)),
            maison(60, 700, 250, 210, True, 190, ((40, 160),)),
            maison(290, 716, 200, 300, False, 90, ((36, 250), (128, 250))),
            maison(480, 706, 170, 180, True, None, ((66, 130),)),
            maison(1290, 700, 220, 240, True, 60, ((140, 190),)),
            maison(1490, 716, 170, 330, False, None, ((40, 280), (100, 280), (40, 180))),
            forme("M-40 696Q500 670 900 700T1640 690V940H-40Z", "#e7ab62", ("#a4502f", "b", 0.85, 0.85)),
            palmier(720, 740, 470, 1.0),
            palmier(1210, 730, 380, 1.0),
            palmier(30, 820, 560, 1.0),
            homme_a_la_valise(930, 800, 1.02),
            # le journal s'envole
            *(groupe(forme("M-30-20L24-28L34 16L-22 24Z", CHAUX, ("#b98a5a", "b", 0.7)), ligne("M-20-10L20-16M-18 0L22-6M-16 10L24 4", "#8a5a3b", 3), t=f"translate({a} {b}) rotate({c}) scale({d})") for a, b, c, d in ((1130, 500, 12, 1.1), (1290, 420, -24, 0.9), (1430, 560, 40, 1.0), (1370, 320, 8, 0.7))),
            vent,
        ]
    )  # fmt: skip


def affiche_sirocco():
    return "".join(
        [
            bandes(["#d9713a", "#e58a44", "#eda354", "#f3bb68", "#f8d083"], -40, 860, l=800, graine=12),
            forme(ovale(430, 330, 200), "#fbe7b0", ("#f0a24c", "b", 0.8)),
            maison(-30, 880, 200, 270, True, 120, ((30, 210),)),
            maison(640, 880, 220, 420, False, None, ((40, 360), (110, 360), (40, 250))),
            forme("M-40 868Q400 846 860 870V1240H-40Z", "#e7ab62", ("#a4502f", "b", 0.85, 0.85)),
            palmier(150, 890, 640, 1.0),
            homme_a_la_valise(420, 1000, 1.7),
            *(ligne([(a, b), (a + 90, b - 8), (a + 200, b + 4)], "#fbdca0", 5, opacity=0.6) for a, b in ((20, 200), (480, 140), (560, 560), (-40, 620), (300, 80), (600, 720))),
            forme(bloc(-40, 1000, 900, 240), "#0d3a5c"),
            titre(["SIROCCO"], "#f8d083", bas=1140, maxi=230),
        ]
    )  # fmt: skip


# ------------------------------------------------------------------ Gardiens de phare (inventé)
def lame(points, couleur, fonce, graine=1, ecume=1.0):
    """Une vague : la crête, son écume, et le dos rayé par le vent."""
    r = random.Random(graine)
    d = lisse(points, ferme=False) + "V1260H-60Z"
    s = [forme(d, couleur, (fonce, "b", 0.9, 0.8))]
    s += [
        ligne([(x, y + 26 + 30 * j), (x + 26, y + 74 + 34 * j)], fonce, 5, opacity=0.6)
        for x, y, _ in le_long(points, 26)
        for j in (0, 1)
    ]
    for x, y, _ in le_long(points, 90):
        s.append(
            f'<circle cx="{x + r.uniform(-10, 10):.0f}" cy="{y + r.uniform(-9, 12):.0f}" r="{r.uniform(5, 17) * ecume:.0f}" fill="#eaf3e6"/>'
        )
    for x, y, _ in le_long(points, 40):
        s.append(
            f'<circle cx="{x + r.uniform(-30, 30):.0f}" cy="{y - r.uniform(20, 80):.0f}" r="{r.uniform(2, 6):.0f}" fill="#eaf3e6"/>'
        )
    return "".join(s)


def phare(x, y, k=1.0):
    fut = "M-62 0L-40-430H40L62 0Z"
    return groupe(
        forme(fut, "#f2e6cc", ("#5b7280", "d", 0.95, 0.8)),
        groupe(
            *(forme(bloc(-80, b, 160, 78), "#b23a2a", ("#54161a", "d", 0.95, 0.8)) for b in (-360, -204, -48)), dans=fut
        ),
        forme(bloc(-58, -444, 116, 18, 4), "#23323c"),
        *(ligne(f"M{a}-444V-470", "#23323c", 4) for a in range(-54, 60, 18)),
        ligne("M-56-470H56", "#23323c", 5),
        forme(bloc(-32, -520, 64, 76), "#ffe08a"),
        ligne("M-32-520V-444M0-520V-444M32-520V-444", "#23323c", 6),
        forme("M-44-518Q-34-562 0-568Q34-562 44-518Z", "#b23a2a", ("#54161a", "d", 0.9)),
        ligne("M0-568V-596", "#23323c", 5),
        *(forme(bloc(a, b, 20, 30, 9), "#ffcf70") for a, b in ((-12, -290), (-10, -130))),
        t=f"translate({x} {y}) scale({k})",
    )


def force_neuf(plan):
    r = random.Random(3)
    pluie = "".join(
        ligne(poly([(x, y), (x - 22, y + 62)], ferme=False), "#8fb3bd", 3, opacity=0.4)
        for x, y in ((r.uniform(0, 1640), r.uniform(-20, 760)) for _ in range(120))
    )
    foyer = (560, 258)
    return "".join(
        [
            bandes(["#0a1a24", "#0f2632", "#163543", "#1e4654"], -40, 620, creux=40, graine=9),
            *(nuage(a, b, c, "#1b3a47", ("#0a1a24", "b", 0.9), graine=i, ventre=0.3) for i, (a, b, c) in enumerate(((-80, 210, 520), (860, 180, 620), (420, 90, 460), (1300, 300, 460)))),
            faisceau([(foyer[0], foyer[1] - 14), (foyer[0], foyer[1] + 14), (1660, 520), (1660, -60)], "#fff0b0", 0.85),
            faisceau([(foyer[0], foyer[1] - 14), (foyer[0], foyer[1] + 14), (-60, 330), (-60, 90)], "#fff0b0", 0.6),
            lame([(-60, 640), (120, 600), (300, 650), (480, 610), (700, 640), (900, 560), (1100, 600), (1300, 540), (1500, 600), (1660, 560)], "#1f5360", "#0f3340", 4, 0.7),
            forme(lisse([(380, 960), (400, 760), (470, 690), (560, 680), (660, 694), (720, 770), (760, 960)]), "#2b3036", ("#0c1116", "d", 0.9)),
            phare(560, 700, 0.86),
            halo(*foyer, 170, "#fff0b0", 0.9),
            # la vague du titre : elle s'enroule au-dessus du bateau
            forme("M860 960C900 700 960 420 1180 300C1330 220 1500 260 1560 360C1470 320 1400 340 1370 400C1420 390 1470 420 1480 470C1420 440 1350 460 1330 530C1320 640 1420 760 1660 780V960Z", "#2c6c78", ("#0f3340", "b", 0.95, 0.9)),
            *(ligne([(a, b), (a + 60, b - 170), (a + 190, b - 330)], "#79b3b4", 7, opacity=0.7) for a, b in ((960, 860), (1030, 880), (1110, 890))),
            *(f'<circle cx="{x + r.uniform(-12, 12):.0f}" cy="{y + r.uniform(-12, 12):.0f}" r="{r.uniform(8, 26):.0f}" fill="#eaf3e6"/>' for x, y, _ in [*le_long([(1010, 470), (1080, 370), (1180, 300), (1330, 246), (1470, 276), (1560, 360)], 46), *le_long([(1560, 362), (1450, 330), (1370, 400)], 18), *le_long([(1370, 400), (1440, 410), (1482, 470)], 16), *le_long([(1480, 470), (1400, 450), (1330, 530)], 14)]),
            *(f'<circle cx="{r.gauss(1440, 90):.0f}" cy="{r.gauss(520, 60):.0f}" r="{r.uniform(2, 8):.0f}" fill="#eaf3e6"/>' for _ in range(60)),
            # le canot du ravitaillement
            groupe(forme("M-110-20H110L82 40H-80Z", "#b23a2a", ("#54161a", "b", 0.9)), ligne("M-112-20H112", "#f2e6cc", 8), forme("M-18-22Q-20-76 6-78Q30-76 28-22Z", "#e6b12e", ("#8a5a14", "d", 0.8)), forme(ovale(6, -88, 15), "#d99a6c"), forme("M-16-92Q6-124 28-92Z", "#e6b12e"), ligne([(16, -56), (60, -30), (110, 30)], "#7a4a2b", 8), halo(-60, -60, 90, "#ffcf70", 0.9), forme(ovale(-60, -60, 10), "#ffe08a"), ligne("M-60-52V-20", "#23323c", 5), t="translate(1210 700) rotate(-14)"),
            lame([(-60, 800), (120, 740), (300, 800), (460, 760), (660, 820), (840, 770), (1040, 830), (1240, 790), (1440, 850), (1660, 800)], "#2c6c78", "#0f3340", 7),
            lame([(-60, 880), (180, 850), (420, 900), (700, 860), (960, 910), (1240, 870), (1660, 900)], "#194652", "#0a2630", 9, 0.8),
            pluie,
        ]
    )  # fmt: skip


def affiche_phare():
    r = random.Random(6)
    return "".join(
        [
            bandes(["#0a1a24", "#0f2632", "#163543", "#1e4654"], -40, 800, l=800, creux=40, graine=9),
            faisceau([(400, 268), (400, 296), (900, 520), (900, 60)], "#fff0b0", 0.9),
            faisceau([(400, 268), (400, 296), (-80, 440), (-80, 120)], "#fff0b0", 0.7),
            forme(lisse([(180, 1000), (220, 860), (300, 800), (400, 790), (520, 806), (600, 880), (640, 1000)]), "#2b3036", ("#0c1116", "d", 0.9)),
            phare(400, 810, 1.1),
            halo(400, 280, 190, "#fff0b0", 0.9),
            lame([(-60, 830), (120, 770), (280, 850), (460, 800), (620, 860), (860, 780)], "#2c6c78", "#0f3340", 7),
            lame([(-60, 920), (180, 880), (420, 930), (640, 880), (860, 930)], "#194652", "#0a2630", 9),
            *(ligne(poly([(x, y), (x - 22, y + 62)], ferme=False), "#8fb3bd", 3, opacity=0.4) for x, y in ((r.uniform(0, 840), r.uniform(-20, 760)) for _ in range(60))),
            titre(["GARDIENS", "DE PHARE"], "#ffe08a", bas=1124, maxi=170, serre=0.8),
        ]
    )  # fmt: skip


# ------------------------------------------------------------------ Le Dernier Autorail (inventé)
def sapin(x, y, h, couleur, fonce):
    s = [forme(bloc(x - h * 0.03, y - h * 0.1, h * 0.06, h * 0.12), "#3b2a24")]
    for i in range(4):
        b, l = y - h * (0.08 + i * 0.2), h * (0.24 - i * 0.045)
        s.append(
            forme(
                f"M{x - l:.0f} {b:.0f}Q{x:.0f} {b - h * 0.05:.0f} {x + l:.0f} {b:.0f}L{x:.0f} {b - h * 0.34:.0f}Z",
                couleur,
                (fonce, "bd", 0.8),
            )
        )
    return "".join(s)


def autorail(x, y, k=1.0):
    caisse = "M-300 0V-70Q-296-116-246-120H246Q296-116 300-70V0Z"
    return groupe(
        forme(caisse, "#f3e3bd", ("#b98a5a", "b", 0.6)),
        groupe(forme(bloc(-310, -52, 620, 60), "#b23a2a", ("#54161a", "b", 0.8)), dans=caisse),
        ligne("M-298-54H298", "#54161a", 4),
        *(forme(bloc(a, -104, 46, 38, 5), "#ffdf8e" if i not in (2, 5) else "#4d6d73", ("#e08a35", "b", 0.6) if i not in (2, 5) else ("#1f3a42", "b", 0.8), trait=("#6d3f20", 3)) for i, a in enumerate(range(-222, 200, 62))),
        *(forme(f"M{a - 11}-66Q{a - 9}-84 {a}-86Q{a + 9}-84 {a + 11}-66Z", ENCRE) for a in (-190, 0, 128)),
        *(forme(bloc(a, -106, 42, 44, 6), "#9fd0cd", ("#33606a", "b", 0.8), trait=("#6d3f20", 4)) for a in (-284, 242)),
        forme(bloc(-60, -146, 130, 28, 8), "#c9b78e", ("#6d5a3a", "b", 0.8)),
        forme(ovale(-296, -34, 9), "#fff3c4", trait=("#54161a", 4)),
        *(forme(ovale(a, 8, 17), "#23282b") + forme(ovale(a, 8, 6), "#8f8a80") for a in (-232, -178, 178, 232)),
        forme(bloc(-312, -4, 624, 9), "#23282b"),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def viaduc(y, h, x0=-60, x1=1660, pas=196):
    s = [
        forme(bloc(x0, y, x1 - x0, 44), "#d9c4a0", ("#8a6a52", "b", 0.8)),
        forme(bloc(x0, y - 10, x1 - x0, 14), "#efe0bf"),
    ]
    for x in range(x0 + 30, x1, pas):
        s.append(
            forme(
                f"M{x} {y + 40}h{pas}v26Q{x + pas - 24} {y + 74} {x + pas - 26} {y + 160}h0Q{x + pas / 2} {y + 20} {x + 26} {y + 160}Q{x + 24} {y + 74} {x} {y + 66}Z",
                "#cdb48d",
                ("#8a6a52", "h", 0.5),
            )
        )
        s.append(
            forme(f"M{x - 26} {y + 60}H{x + 26}L{x + 36} {y + h}H{x - 36}Z", "#d9c4a0", ("#7a5b48", "d", 0.9, 0.9))
        )
        s += [
            ligne(f"M{x - 26} {y + 60 + j * 46}h{30 if j % 2 else 48}", "#a88c6c", 3)
            for j in range(1, int((h - 60) / 46))
        ]
    return "".join(s)


def autorail_du_matin(plan):
    return "".join(
        [
            bandes(["#7fb0b0", "#a5c4b4", "#cdd6b6", "#efe0b4", "#f9d79a"], -40, 460, creux=18, graine=5),
            forme(ovale(330, 300, 84), "#fff3cf"),
            forme("M-40 470L150 300L300 400L520 210L700 380L860 290L1060 420L1290 200L1460 350L1640 260V640H-40Z", "#8fa9a0", ("#d9d3ac", "b", 0.9, 0.7)),
            forme("M-40 560L200 430L420 520L640 400L880 540L1120 430L1380 550L1640 420V760H-40Z", "#5f8a80", ("#cfd3ae", "b", 0.9, 0.75)),
            forme("M-40 720Q200 620 420 700T860 690T1260 700T1640 640V940H-40Z", "#3f6e60", ("#b9c9a4", "b", 0.75, 0.8)),
            # le brouillard dort encore dans la vallée
            flou(10, *(forme(ovale(a, b, c, d), "#f2ead0", opacity=0.75) for a, b, c, d in ((300, 800, 380, 40), (900, 770, 420, 34), (1400, 810, 360, 42)))),
            viaduc(560, 420),
            autorail(720, 546, 1.0),
            forme("M-40 940V850Q220 800 460 860T980 850T1640 800V940Z", "#2c5146", ("#14302b", "b", 0.9)),
            *(sapin(a, b, c, "#2f5d49", "#14302b") for a, b, c in ((60, 900, 330), (170, 930, 240), (1390, 900, 300), (1500, 930, 390), (1290, 940, 200), (380, 940, 170))),
            # une buse, une cloche de brume, et le chef de halte qui attend
            ligne([(1060, 190), (1096, 170), (1120, 190), (1144, 168), (1182, 186)], "#3b4a45", 7),
        ]
    )  # fmt: skip


def affiche_autorail():
    return "".join(
        [
            bandes(["#7fb0b0", "#a5c4b4", "#cdd6b6", "#efe0b4", "#f9d79a"], -40, 620, l=800, creux=18, graine=5),
            forme(ovale(560, 260, 130), "#fff3cf"),
            forme("M-40 560L130 330L290 470L450 260L640 470L860 330V800H-40Z", "#8fa9a0", ("#d9d3ac", "b", 0.9, 0.7)),
            forme("M-40 720L200 540L420 660L640 540L860 640V900H-40Z", "#5f8a80", ("#cfd3ae", "b", 0.9, 0.75)),
            flou(10, forme(ovale(400, 880, 420, 40), "#f2ead0", opacity=0.8)),
            viaduc(620, 420, -60, 860),
            autorail(410, 606, 1.12),
            *(sapin(a, b, c, "#2f5d49", "#14302b") for a, b, c in ((50, 980, 380), (740, 990, 430), (650, 990, 240), (170, 1000, 220))),
            forme(bloc(-40, 914, 900, 330), "#23463c"),
            titre(["LE DERNIER", "AUTORAIL"], "#f9d79a", bas=1124, maxi=140, serre=0.84),
        ]
    )  # fmt: skip


OEUVRES = [
    Oeuvre(vampires, affiche_vampires, ((0, 0, 1600), (330, 190, 920))),
    Oeuvre(palier, affiche_palier, ((200, 0, 1200), (560, 150, 700)), 4 / 3),
    Oeuvre(sirocco, affiche_sirocco, ((0, 0, 1600), (620, 300, 1000))),
    Oeuvre(force_neuf, affiche_phare, ((0, 0, 1600), (780, 220, 820))),
    Oeuvre(autorail_du_matin, affiche_autorail, ((0, 0, 1600), (330, 240, 860))),
]
