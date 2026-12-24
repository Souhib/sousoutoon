"""Dessins animés : l'encre épaisse, les couleurs franches."""

import math
import random

from oeuvre import Oeuvre
from trait import (
    CHAUX, ENCRE, bandes, bloc, forme, fuseau, groupe, halo, le_long, lettres, ligne, lisse, nuage, ovale, poly,
    titre,
)  # fmt: skip

GRAS = (ENCRE, 8)

# ------------------------------------------------------------------ Fantasmagorie (Émile Cohl, 1908)
CRAIE = "#f4efe0"


def craie(d, e=7, **k):
    return ligne(d, CRAIE, e, **k)


def fantoche(x, y, k=1.0, bras="haut"):
    """Le bonhomme de craie : un rond, un chapeau pointu, et tout le reste en fil de fer."""
    membres = {
        "haut": [[(-34, 74), (-70, 20), (-64, -80)], [(34, 74), (72, 20), (66, -80)]],
        "salut": [[(-34, 74), (-84, 96), (-110, 60)], [(34, 74), (92, 40), (120, -30)]],
    }[bras]
    return groupe(
        craie(ovale(0, 0, 46)),
        craie("M-44-20L-6-124L42-22"),
        craie(ovale(-6, -132, 9)),
        craie("M-20-58h30M-13-80h16"),
        *(craie(ovale(a, -6, 3)) for a in (-16, 14)),
        craie([(-20, 16), (0, 27), (22, 14)]),
        craie(lisse([(-36, 56), (-20, 46), (-4, 58), (14, 46), (34, 56), (20, 70), (0, 62), (-20, 72)])),
        craie(lisse([(-34, 72), (34, 72), (48, 180), (-46, 180)], tension=0.4)),
        *(craie(ovale(0, b, 7), 5) for b in (100, 130, 160)),
        *(craie(b) for b in membres),
        craie([(-26, 182), (-44, 240), (-30, 296), (-62, 302)]),
        craie([(26, 182), (44, 236), (36, 296), (70, 302)]),
        t=f"translate({x} {y}) scale({k})",
    )


def main_du_dessinateur(x, y, k=1.0):
    """Elle entre par le bord et finit le trait."""
    peau, fonce = "#e8c9a2", "#8a5f42"
    return groupe(
        forme(poly([(190, 130), (520, 200), (520, 470), (150, 330)]), "#23282b"),
        forme(poly([(150, 120), (212, 134), (176, 344), (112, 322)]), CRAIE, ("#9aa3a0", "d", 0.8)),
        forme(
            lisse(
                [
                    (140, 140),
                    (70, 70),
                    (10, 40),
                    (-30, 50),
                    (-30, 84),
                    (10, 100),
                    (-30, 130),
                    (-36, 170),
                    (-8, 196),
                    (20, 240),
                    (70, 280),
                    (130, 300),
                ]
            ),
            peau,
            (fonce, "b", 0.8, 0.8),
        ),
        forme(fuseau([(110, 110), (50, 34), (-6, 6), (-50, 30)], 60, 44, 38, 26), peau, (fonce, "b", 0.5)),
        *(
            ligne(p, fonce, 5)
            for p in (
                [(-22, 100), (20, 106), (56, 98)],
                [(-24, 140), (14, 146), (50, 138)],
                [(-4, 194), (26, 190), (54, 178)],
            )
        ),
        forme(fuseau([(16, 70), (-60, 44), (-112, 18)], 20, 20, 16), "#fffdf4", ("#b9b4a2", "b", 0.8)),
        t=f"translate({x} {y}) scale({k})",
    )


def fantasmagorie(plan):
    r = random.Random(3)
    poussiere = "".join(
        f'<circle cx="{r.uniform(0, 1600):.0f}" cy="{r.uniform(0, 900):.0f}" r="{r.uniform(1, 3):.1f}" fill="{CRAIE}" opacity="{r.uniform(0.1, 0.4):.2f}"/>'
        for _ in range(260)
    )
    essuye = "".join(
        ligne([(x, y), (x + 200, y - 24), (x + 420, y + 10)], CRAIE, 46, opacity=0.035)
        for x, y in ((r.uniform(-100, 1300), r.uniform(60, 860)) for _ in range(16))
    )
    return "".join(
        [
            forme(bloc(-40, -40, 1700, 1000), "#1d2422", ("#0b0f0e", "b", 0.7)),
            essuye,
            poussiere,
            # la barre où il se pend
            craie("M120 168H760M150 168V60M730 168V60"),
            fantoche(330, 262, 1.05),
            # l'éléphant qui sort de la bouteille
            craie("M560 790H760M600 790V640Q600 610 634 596V540H690V596Q724 610 724 640V790M634 560H690"),
            craie([(662, 540), (650, 470), (700, 420), (760, 410)]),
            craie(lisse([(770, 420), (800, 340), (900, 310), (1000, 350), (1030, 440), (1000, 540), (930, 560), (830, 540)])),
            craie("M860 552V620H900V562M960 552V620H1000V540"),
            craie(lisse([(808, 372), (850, 350), (884, 400), (858, 450), (816, 430)])),
            craie(ovale(790, 402, 4)),
            craie([(770, 440), (740, 480), (760, 510)], 6),
            craie([(1030, 430), (1064, 450), (1070, 490)], 5),
            # une fleur, puis un parapluie, puis on ne sait plus
            craie([(1210, 790), (1204, 660), (1220, 560)]),
            *(craie(ovale(1220 + 40 * math.cos(a), 510 + 40 * math.sin(a), 22)) for a in [i * math.pi / 3 for i in range(6)]),
            craie(ovale(1220, 510, 15)),
            craie([(1208, 720), (1150, 690), (1130, 640), (1180, 660), (1206, 700)], 6),
            craie("M60 796H520M840 796H1130"),
            # le trait en cours
            craie([(1290, 330), (1340, 250), (1420, 240), (1440, 300), (1392, 360), (1360, 420), (1420, 470)]),
            main_du_dessinateur(1530, 446, 0.9),
        ]
    )  # fmt: skip


def affiche_fantasmagorie():
    r = random.Random(3)
    return "".join(
        [
            forme(bloc(-40, -40, 900, 1300), "#1d2422", ("#0b0f0e", "b", 0.7)),
            *(
                ligne([(x, y), (x + 200, y - 24), (x + 420, y + 10)], CRAIE, 46, opacity=0.04)
                for x, y in ((r.uniform(-100, 500), r.uniform(60, 1100)) for _ in range(12))
            ),
            craie("M60 176H740M100 176V60M700 176V60", 9),
            fantoche(330, 344, 1.7),
            main_du_dessinateur(610, 700, 0.95),
            titre(["FANTASMAGORIE"], CRAIE, bas=1080, maxi=200, l=700),
            craie("M60 1120H740", 8),
        ]
    )


# ------------------------------------------------------------------ Gertie le dinosaure (Winsor McCay, 1914)
PLUME = "#3b2a22"


def gertie(x, y, k=1.0):
    peau, fonce = "#c9d2a0", "#6d7a4e"
    t = (PLUME, 6)
    cou = [(180, -210), (250, -330), (240, -470), (300, -590), (390, -620)]
    return groupe(
        forme(fuseau([(-160, -150), (-330, -60), (-470, -40), (-600, -120)], 150, 84, 40, 6), peau, (fonce, "b", 0.8), trait=t),
        *(forme(lisse([(a, -160), (a + 100, -160), (a + 92, -20), (a + 104, 0), (a - 6, 0), (a + 4, -30)], tension=0.6), "#aeb985", (fonce, "b", 0.8), trait=t) for a in (-120, 150)),
        ligne(fuseau(cou, 170, 104, 74, 62, 60), *t),
        forme(lisse([(-230, -140), (-170, -270), (0, -320), (170, -290), (250, -200), (240, -110), (120, -70), (-120, -70)]), peau, (fonce, "b", 0.9, 0.8), trait=t),
        forme(fuseau(cou, 166, 100, 70, 58, 56), peau, (fonce, "h", 0.35, 0.6)),
        *(forme(lisse([(a, -170), (a + 118, -170), (a + 104, -20), (a + 118, 2), (a - 8, 2), (a + 6, -30)], tension=0.6), peau, (fonce, "b", 0.8), trait=t) for a in (-210, 60)),
        *(ligne(f"M{a + b} 0v-14", PLUME, 5) for a in (-196, 74) for b in (0, 28, 56, 84)),
        # la tête, et le bon regard
        forme(lisse([(330, -580), (330, -650), (390, -690), (470, -664), (560, -640), (580, -600), (530, -574), (440, -566), (370, -552)]), peau, (fonce, "b", 0.7, 0.7), trait=t),
        ligne([(570, -604), (500, -596), (440, -606), (424, -618)], PLUME, 6),
        forme(ovale(418, -650, 17, 15), "#fffaf0", trait=(PLUME, 5)) + forme(ovale(424, -648, 7), PLUME),
        ligne([(396, -676), (420, -684), (442, -674)], PLUME, 5) + forme(ovale(552, -630, 5), PLUME),
        *(ligne([(a, b), (a + 14, b + 10), (a + 28, b + 4)], fonce, 5) for a, b in ((-120, -260), (-60, -230), (20, -270), (80, -230), (-20, -190), (140, -250), (-150, -200))),
        # une branche dans la bouche
        ligne([(520, -598), (590, -560), (640, -500)], "#6b4a2c", 9),
        *(forme(ovale(a, b, 21, 10, c), "#7a8f4a", trait=(PLUME, 4)) for a, b, c in ((590, -586, 30), (612, -530, -40), (640, -548, 60), (650, -484, 80), (574, -548, -70))),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def dompteur(x, y, k=1.0):
    n = PLUME
    return groupe(
        forme(fuseau([(-10, -70), (-16, 0)], 22, 15), n) + forme(fuseau([(12, -70), (18, 0)], 22, 15), n),
        forme(lisse([(-26, -150), (22, -150), (30, -70), (14, -60), (-34, -40), (-34, -80)], tension=0.5), n),
        forme(poly([(4, -150), (22, -150), (18, -100)]), "#f1e4c3"),
        forme(ovale(2, -174, 19, 21), "#e5c39c", trait=(n, 4)),
        forme("M-22-184H26V-190H16V-222H-12V-190H-22Z", n),
        ligne([(8, -166), (18, -164)], n, 5),
        forme(fuseau([(18, -140), (54, -150), (82, -178)], 17, 13, 10), n),
        ligne([(82, -178), (150, -250), (230, -230), (260, -170), (320, -190)], n, 4),
        t=f"translate({x} {y}) scale({k})",
    )


def arbre(x, y, k=1.0):
    r = random.Random(5)
    feuilles = "".join(
        forme(
            ovale(r.gauss(0, 74), -330 + r.gauss(0, 48), r.uniform(34, 54), r.uniform(28, 42)),
            "#8fa35a",
            ("#4d5f35", "b", 0.7),
            trait=(PLUME, 4),
        )
        for _ in range(15)
    )
    return groupe(forme(lisse([(-26, 0), (-14, -120), (-40, -260), (0, -220), (36, -280), (18, -120), (34, 0)], tension=0.6), "#a87f55", ("#5b3f2a", "d", 0.8), trait=(PLUME, 6)), feuilles,
                  *(forme(ovale(a, b, 12), "#c9533a", trait=(PLUME, 4)) for a, b in ((-60, -300), (20, -350), (70, -310), (-10, -290), (-90, -350))), t=f"translate({x} {y}) scale({k})")  # fmt: skip


def au_bord_du_lac(plan):
    hachures = "".join(
        ligne([(x, y), (x + 60, y)], "#a98f63", 3, opacity=0.6)
        for x, y in ((random.Random(i).uniform(0, 1540), random.Random(i + 99).uniform(610, 690)) for i in range(26))
    )
    return "".join(
        [
            forme(bloc(-40, -40, 1700, 1000), "#f1e4c3", ("#d9bf8a", "b", 0.5)),
            nuage(150, 220, 300, "#fbf3dc", ("#d9bf8a", "b", 0.6), graine=4, trait=(PLUME, 4), ventre=0.28),
            nuage(1180, 160, 240, "#fbf3dc", ("#d9bf8a", "b", 0.6), graine=6, trait=(PLUME, 4), ventre=0.28),
            forme(lisse([(-60, 600), (60, 420), (170, 330), (260, 420), (380, 380), (500, 520), (640, 600)]), "#c9b288", ("#8f7650", "bd", 0.9, 0.8), trait=(PLUME, 5)),
            forme(lisse([(1040, 600), (1180, 440), (1320, 360), (1430, 280), (1540, 400), (1680, 440), (1700, 600)]), "#c9b288", ("#8f7650", "bd", 0.9, 0.8), trait=(PLUME, 5)),
            *(ligne([(a, b), (a + 20, b + 60), (a + 8, b + 110)], "#8f7650", 4) for a, b in ((160, 380), (210, 420), (420, 430), (1430, 330), (1390, 400), (1520, 440))),
            forme(bloc(-40, 590, 1700, 120), "#a9c4ba", ("#6d9690", "b", 0.7), trait=(PLUME, 5)),
            hachures,
            # une petite tête sort de l'eau
            forme(fuseau([(1290, 640), (1300, 590), (1330, 570)], 20, 17, 13), "#8fa35a", trait=(PLUME, 4)) + forme(ovale(1338, 568, 20, 11, 10), "#8fa35a", trait=(PLUME, 4)),
            *(ligne(ovale(1292, 642, 34 + i * 26, 7 + i * 4), "#6d9690", 4) for i in range(3)),
            forme("M-40 700Q300 670 700 690T1640 680V940H-40Z", "#dcc48e", ("#a98a52", "b", 0.8), trait=(PLUME, 5)),
            forme(lisse([(-60, 720), (-40, 520), (60, 460), (190, 500), (250, 620), (260, 720)]), "#b59a70", ("#6d5638", "b", 0.9), trait=(PLUME, 6)),
            forme(lisse([(30, 716), (40, 600), (110, 560), (180, 610), (196, 716)]), PLUME),
            arbre(1420, 800, 1.24),
            gertie(700, 850, 0.98),
            dompteur(260, 868, 1.1),
            *(forme(ovale(a, b, c, c * 0.6), "#c9b288", ("#6d5638", "b", 0.8), trait=(PLUME, 5)) for a, b, c in ((420, 872, 30), (470, 884, 18), (1240, 860, 34), (1560, 880, 40))),
        ]
    )  # fmt: skip


def affiche_gertie():
    return "".join(
        [
            forme(bloc(-40, -40, 900, 1300), "#f1e4c3", ("#d9bf8a", "b", 0.5)),
            nuage(40, 200, 250, "#fbf3dc", ("#d9bf8a", "b", 0.6), graine=4, trait=(PLUME, 4), ventre=0.28),
            forme(lisse([(-60, 660), (90, 470), (220, 400), (340, 480), (520, 540), (700, 460), (860, 600), (860, 760), (-60, 760)]), "#c9b288", ("#8f7650", "bd", 0.9, 0.8), trait=(PLUME, 5)),
            forme(bloc(-60, 660, 940, 90), "#a9c4ba", ("#6d9690", "b", 0.7), trait=(PLUME, 5)),
            forme("M-60 740Q400 710 880 740V1260H-60Z", "#dcc48e", trait=(PLUME, 5)),
            gertie(262, 880, 0.88),
            dompteur(690, 896, 1.0),
            forme(bloc(-40, 920, 900, 330), "#8c3a2a"),
            titre(["GERTIE", "LE DINOSAURE"], "#f7e9c4", bas=1118, maxi=180, serre=0.78),
        ]
    )  # fmt: skip


# ------------------------------------------------------------------ Capitaine Pastèque
CHAIR, ECORCE = "#e8433f", "#2f8f4e"


def tranche(x, y, k=1.0):
    """La Tranche, trois-mâts : une demi-pastèque qui prend l'eau par les pépins."""
    coque = "M-430-60Q-400 150-190 200H190Q400 150 430-60Z"
    return groupe(
        ligne("M-60-60V-620", ENCRE, 36) + ligne("M-60-60V-620", "#a86d3a", 21),
        forme(lisse([(-40, -590), (190, -540), (260, -380), (200, -190), (-40, -170), (30, -380)], tension=0.7), CHAUX, ("#c99b73", "b", 0.7), trait=GRAS),
        groupe(*(forme(bloc(-60, b, 360, 46), "#3fa3b8") for b in (-520, -400, -280)), dans=lisse([(-36, -584), (184, -536), (252, -380), (194, -196), (-36, -176), (34, -380)], tension=0.7)),
        forme(poly([(-60, -640), (-190, -604), (-60, -566)]), ENCRE) + forme(lisse([(-128, -608), (-112, -622), (-92, -612), (-96, -594), (-120, -592)]), CHAUX),
        forme(coque, ECORCE, ("#14523a", "b", 0.9, 0.8), trait=GRAS),
        groupe(*(forme(lisse([(a, -70), (a + 34, -60), (a * 0.72 + 26, 220), (a * 0.72 - 14, 220)]), "#1d6b3f") for a in range(-420, 460, 104)), dans=coque),
        forme("M-430-60Q-410 20-360 76H360Q410 20 430-60Z", "#f4f0cf", trait=(ENCRE, 6)),
        forme("M-424-60Q-396 6-350 46H350Q396 6 424-60Z", CHAIR, ("#a31f35", "b", 0.7), trait=(ENCRE, 6)),
        *(forme(lisse([(a, b - 13), (a + 8, b + 4), (a, b + 13), (a - 8, b + 4)]), ENCRE) for a, b in ((-330, -14), (-250, 14), (-170, -16), (-90, 16), (0, -14), (90, 16), (170, -14), (250, 14), (330, -16))),
        *(forme(ovale(a, 128, 27), "#17110e", trait=(CHAUX, 7)) for a in (-160, 0, 160)),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def capitaine(x, y, k=1.0):
    corps = ovale(0, -130, 118, 112)
    return groupe(
        *(ligne([(s * 44, -30), (s * 52, 14), (s * 48, 44)], ENCRE, 20) + forme(lisse([(s * 24, 40), (s * 62, 26), (s * 98, 46), (s * 90, 64), (s * 26, 64)]), "#6d3420", trait=(ENCRE, 6)) for s in (-1, 1)),
        # un sabre en banane
        ligne([(-104, -120), (-160, -150), (-196, -206)], ENCRE, 18),
        forme(lisse([(-188, -200), (-250, -250), (-276, -340), (-256, -370), (-232, -290), (-176, -232)]), "#ffd23f", ("#b5741a", "g", 0.7), trait=(ENCRE, 7)),
        forme(ovale(-196, -208, 21), CHAUX, trait=(ENCRE, 7)),
        ligne([(104, -120), (156, -96), (150, -36)], ENCRE, 18) + forme(ovale(148, -30, 19), CHAUX, trait=(ENCRE, 7)),
        forme(corps, ECORCE, ("#14523a", "bd", 0.95, 0.8), ("#a6dd7a", "hg", 0.7, 0.35), trait=GRAS),
        groupe(*(ligne([(a, -260), (a * 1.7 + 6, -130), (a, 0)], "#1d6b3f", 17) for a in (-66, -30, 30, 66)), dans=corps),
        # le visage, taillé dans l'écorce
        forme(ovale(36, -140, 32, 35), "#fffaf0", trait=(ENCRE, 7)) + forme(ovale(28, -136, 13), ENCRE) + forme(ovale(24, -142, 4.5), "#fffaf0"),
        ligne("M-114-196L96-172", ENCRE, 8) + forme(lisse([(-70, -174), (-12, -168), (-18, -118), (-44, -106), (-70, -124)], tension=0.7), ENCRE),
        forme(lisse([(-52, -80), (0, -68), (58, -86), (40, -42), (0, -28), (-36, -40)]), CHAIR, ("#7a1628", "h", 0.7), trait=(ENCRE, 7)),
        *(forme(poly([(a, -72), (a + 16, -72), (a + 8, -56)]), "#fffaf0") for a in (-22, 12)),
        # le bicorne
        forme(lisse([(-150, -206), (-100, -244), (-70, -330), (0, -356), (72, -330), (104, -244), (152, -206), (70, -224), (0, -230), (-70, -224)]), "#223056", ("#0d1430", "b", 0.8), trait=GRAS),
        forme(lisse([(0, -324), (18, -300), (12, -276), (0, -268), (-12, -276), (-18, -300)]), CHAUX) + "".join(forme(ovale(a, -300, 5), "#223056") for a in (-7, 7)),
        ligne([(-138, -212), (-70, -232), (0, -238), (70, -232), (140, -212)], "#ffd23f", 8),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def flots(y, couleur, fonce, creux=34, pas=150, dec=0, l=1600):
    d = f"M{-pas + dec} {y}" + "".join(
        f"q{pas * 0.25:.0f} {-creux * 1.5:.0f} {pas * 0.55:.0f} {-creux * 0.5:.0f}t{pas * 0.45:.0f} {creux * 0.5:.0f}"
        for _ in range(int(l / pas) + 3)
    )
    return forme(d + "V1260H-200Z", couleur, (fonce, "b", 0.6), trait=(ENCRE, 7))


def mouette(x, y, k=1.0):
    return groupe(forme(lisse([(0, 0), (-50, -44), (-112, -34), (-60, -18), (-20, 16), (20, 24), (52, 8), (110, -40), (58, -40), (24, 0)]), "#fffaf0", trait=(ENCRE, 6)), forme(poly([(20, 22), (46, 30), (22, 34)]), "#f2a62e", trait=(ENCRE, 4)), t=f"translate({x} {y}) scale({k})")  # fmt: skip


def pasteque(plan):
    return "".join(
        [
            bandes(["#38b6c9", "#63c9cf", "#97dccf", "#d2ecc4"], -40, 640, creux=16, graine=4),
            forme(ovale(250, 220, 104), "#ffd23f", trait=GRAS),
            *(ligne(poly([(250 + 130 * math.cos(a), 220 + 130 * math.sin(a)), (250 + 178 * math.cos(a), 220 + 178 * math.sin(a))], ferme=False), "#ffd23f", 15) for a in [i * math.pi / 7 for i in range(14)]),
            nuage(1090, 250, 340, "#fffaf0", ("#97c9cf", "b", 0.6), graine=4, trait=GRAS, ventre=0.36),
            # l'île au loin, son palmier, sa croix
            forme(lisse([(1300, 640), (1360, 560), (1450, 530), (1560, 570), (1640, 640)]), "#ffdf8e", ("#c9873a", "b", 0.7), trait=GRAS),
            forme(fuseau([(1460, 540), (1476, 460), (1500, 400)], 24, 18, 14), "#a86d3a", trait=(ENCRE, 6)),
            *(forme(fuseau([(1500, 400), (1500 + a * 0.6, 400 + b), (1500 + a, 400 + b + 40)], 8, 28, 2), ECORCE, trait=(ENCRE, 5)) for a, b in ((-96, -28), (-54, -64), (40, -66), (96, -34))),
            ligne("M1380 590l34 30m0-34l-32 34", CHAIR, 11),
            flots(650, "#1f93b0", "#0f5f80", 30, 170, 30),
            groupe(tranche(760, 610, 0.98), capitaine(900, 560, 0.98), t="rotate(-4 760 600)"),
            flots(770, "#2aa7bf", "#0f5f80", 40, 190, -40),
            # un aileron très poli
            forme("M270 800Q290 700 350 680Q338 750 372 806Z", "#5f7f8f", ("#2f4a5a", "d", 0.8), trait=GRAS),
            flots(850, "#48bccb", "#1f7f9a", 38, 160, 20),
            mouette(1130, 400, 0.9),
            mouette(520, 150, 0.7),
        ]
    )  # fmt: skip


def affiche_pasteque():
    return "".join(
        [
            bandes(["#38b6c9", "#63c9cf", "#97dccf", "#d2ecc4"], -40, 800, l=800, creux=16, graine=4),
            *(
                forme(
                    poly(
                        [
                            (400, 520),
                            (400 + 900 * math.cos(a), 520 + 900 * math.sin(a)),
                            (400 + 900 * math.cos(a + 0.2), 520 + 900 * math.sin(a + 0.2)),
                        ]
                    ),
                    "#ffe58a",
                    opacity=0.7,
                )
                for a in [i * math.pi / 8 for i in range(16)]
            ),
            capitaine(420, 720, 1.55),
            flots(830, "#1f93b0", "#0f5f80", 36, 180, 30, l=800),
            forme(bloc(-40, 912, 900, 340), CHAIR, trait=GRAS),
            titre(["CAPITAINE", "PASTÈQUE"], "#fff3c4", bas=1146, maxi=132, serre=0.88),
        ]
    )


# ------------------------------------------------------------------ Grand Prix Escargot
def escargot(x, y, k, coquille, fonce, numero, casque, plisse=False):
    corps = [(-200, 0), (-90, -8), (60, -10), (150, -40), (186, -130)]
    spire = [(-20 + (92 - i * 6.2) * math.cos(i * 0.62), -112 + (92 - i * 6.2) * math.sin(i * 0.62)) for i in range(15)]
    return groupe(
        *(ligne([(-230 - i * 40, -20 - i * 34), (-330 - i * 50, -20 - i * 34)], "#fffaf0", 10) for i in range(4)),
        ligne([(-200, 4), (-420, 10)], "#d9f0c0", 14, opacity=0.8),
        forme(fuseau(corps, 14, 56, 66, 70, 78), "#f2c78a", ("#a8643f", "b", 0.8), trait=GRAS),
        forme(ovale(-20, -112, 108), coquille, (fonce, "bg", 0.9, 0.8), trait=GRAS),
        ligne(spire, ENCRE, 7),
        forme(ovale(-20, -112, 46), CHAUX, trait=(ENCRE, 6)),
        lettres(str(numero), -20, -88, 72, ENCRE),
        *(ligne([(a, -160), (a + 14, -214), (a + b, -250)], ENCRE, 9) + forme(ovale(a + b, -258, 20), "#fffaf0", trait=(ENCRE, 6)) + forme(ovale(a + b + 6, -256, 8), ENCRE) for a, b in ((164, 10), (204, 44))),
        forme("M136-140Q140-210 194-208Q242-200 238-140Z", casque, ("#17110e", "b", 0.5), trait=(ENCRE, 7)),
        ligne([(176, -108), (198, -96), (222, -110)] if not plisse else [(176, -98), (200, -108), (224, -96)], ENCRE, 7),
        *(ligne([(172, -124), (190, -118)], ENCRE, 7) for _ in range(int(plisse))),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def salade(x, y, k=1.0, graine=1):
    r = random.Random(graine)
    feuilles = []
    for i, (a, b, c) in enumerate(((-110, -60, 78), (110, -60, 78), (-60, -120, 84), (64, -124, 84), (0, -80, 96))):
        n = 11
        bord = [
            (a + c * (1 + 0.16 * (-1) ** j) * math.cos(t), b + c * (0.9 + 0.12 * (-1) ** j) * math.sin(t))
            for j in range(2 * n)
            for t in (math.pi * j / n,)
        ]
        feuilles.append(
            forme(
                lisse(bord),
                ("#6fbf4a", "#7fcc55", "#5fb046", "#8ad860", "#a5e27a")[i],
                ("#2f7a3a", "b", 0.7),
                trait=(ENCRE, 6),
            )
        )
        feuilles.append(ligne([(a, b + c * 0.7), (a + r.uniform(-8, 8), b), (a, b - c * 0.5)], "#e2f5bd", 7))
    return groupe(*feuilles, t=f"translate({x} {y}) scale({k})")


def damier(x, y, l, h, n, m):
    s = [forme(bloc(x, y, l, h), CHAUX)]
    s += [
        forme(bloc(x + i * l / n, y + j * h / m, l / n, h / m), ENCRE)
        for i in range(n)
        for j in range(m)
        if (i + j) % 2
    ]
    return "".join(s) + ligne(bloc(x, y, l, h), *GRAS)


def grand_prix(plan):
    piste = "M-40 560Q500 500 900 560T1640 540V840Q1000 880 600 830T-40 860Z"
    return "".join(
        [
            bandes(["#4fb8e0", "#7fcbe6", "#b5e1ea"], -40, 420, creux=16, graine=3),
            nuage(120, 190, 300, "#fffaf0", ("#8fc7dc", "b", 0.6), graine=2, trait=GRAS, ventre=0.34),
            nuage(1240, 160, 280, "#fffaf0", ("#8fc7dc", "b", 0.6), graine=6, trait=GRAS, ventre=0.34),
            # la clôture du potager, et le public dans les salades
            *(forme(f"M{a} 470V250l34-40l34 40V470Z", "#fff3d6", ("#c9a06a", "d", 0.7), trait=(ENCRE, 6)) for a in range(-20, 1620, 96)),
            forme(bloc(-40, 300, 1700, 30), "#f2dcae", trait=(ENCRE, 6)),
            forme("M-40 450Q400 400 900 440T1640 420V940H-40Z", "#7a4a2c", ("#3d2216", "b", 0.7), trait=GRAS),
            *(salade(a, b, c, i) for i, (a, b, c) in enumerate(((90, 530, 0.78), (420, 500, 0.7), (740, 510, 0.74), (1480, 520, 0.8)))),
            *(forme(poly([(a - 22, 520), (a + 22, 520), (a, 640)]), "#f08a2e", ("#a8481a", "b", 0.7), trait=(ENCRE, 6)) + "".join(ligne([(a, 520), (a + d, 480), (a + d * 1.7, 440)], "#3f9a4a", 9) for d in (-20, 0, 20)) for a in (250, 590)),
            forme(piste, "#c98a52", ("#8a4f2a", "b", 0.7), trait=GRAS),
            *(ligne([(a, 700), (a + 90, 700)], "#f2dcae", 11) for a in range(20, 1300, 180)),
            # l'arrivée
            ligne("M1130 660V200M1510 640V180", "#e8433f", 26) + ligne("M1143 660V200M1497 640V180", ENCRE, 6),
            groupe(damier(1100, 170, 440, 116, 10, 3), t="rotate(-3 1320 230)"),
            forme(poly([(1140, 560), (1230, 556), (1330, 850), (1220, 852)]), CHAUX) + "".join(forme(poly([(1140 + (i % 2) * 45 + j * 15.6, 560 + j * 58), (1185 + (i % 2) * 45 + j * 15.6, 559 + j * 58), (1200 + (i % 2) * 45 + j * 15.6, 616 + j * 58), (1156 + (i % 2) * 45 + j * 15.6, 617 + j * 58)]), ENCRE) for j in range(5) for i in (j,)),
            escargot(420, 668, 0.8, "#4f8fe0", "#1f3f8c", 7, "#ffd23f", True),
            escargot(1010, 716, 0.94, "#e8433f", "#7a1628", 1, "#3fa3b8"),
            escargot(560, 852, 1.0, "#ffd23f", "#b5741a", 4, "#e8433f", True),
            # la coccinelle au drapeau
            groupe(ligne("M30-60L70-190", "#6d3420", 9), forme(lisse([(70, -190), (130, -210), (190, -180), (180, -110), (120, -136), (60, -116)]), "#a5e27a", trait=(ENCRE, 6)), forme(ovale(0, -40, 46, 42), "#e8433f", ("#7a1628", "b", 0.8), trait=(ENCRE, 7)), ligne("M0-80V0", ENCRE, 6), *(forme(ovale(a, b, 9), ENCRE) for a, b in ((-22, -52), (22, -52), (-20, -22), (20, -22))), forme(ovale(0, -88, 25, 21), ENCRE), *(forme(ovale(a, -92, 6), "#fffaf0") for a in (-9, 9)), t="translate(1420 640) scale(1.15)"),
            salade(1560, 900, 1.0, 9),
            salade(60, 930, 0.9, 5),
        ]
    )  # fmt: skip


def affiche_grand_prix():
    return "".join(
        [
            bandes(["#4fb8e0", "#7fcbe6", "#b5e1ea"], -40, 520, l=800, creux=16, graine=3),
            groupe(damier(60, 90, 680, 150, 12, 3), t="rotate(-4 400 160)"),
            forme("M-60 560Q400 500 860 560V1260H-60Z", "#7a4a2c", trait=GRAS),
            salade(110, 600, 0.9, 1),
            salade(700, 600, 0.9, 3),
            forme("M-60 680Q400 630 860 680V1260H-60Z", "#c98a52", ("#8a4f2a", "b", 0.7), trait=GRAS),
            escargot(330, 700, 0.8, "#4f8fe0", "#1f3f8c", 7, "#ffd23f", True),
            escargot(384, 880, 1.36, "#e8433f", "#7a1628", 1, "#3fa3b8"),
            forme(bloc(-40, 930, 900, 320), "#ffd23f", trait=GRAS),
            titre(["GRAND PRIX", "ESCARGOT"], ENCRE, bas=1136, maxi=122, serre=0.9),
        ]
    )


# ------------------------------------------------------------------ La Girafe du sixième
def girafe(x, y, cou, k=1.0):
    """`cou` : la hauteur du cou. Elle traverse l'étage du dessus sans demander."""
    robe, tache, t = "#ffc648", "#c9702a", (ENCRE, 7)
    corps = lisse([(-150, -150), (-130, -240), (-10, -262), (120, -250), (150, -170), (110, -110), (-110, -106)])
    long = fuseau([(86, -200), (130, -300), (136, -200 - cou * 0.6), (140, -200 - cou)], 100, 66, 54, 52)
    r = random.Random(5)
    taches = "".join(
        forme(
            lisse(
                [
                    (a + c * math.cos(q) * r.uniform(0.7, 1.2), b + c * math.sin(q) * r.uniform(0.7, 1.2))
                    for q in [i * math.pi / 3 for i in range(6)]
                ]
            ),
            tache,
        )
        for a, b, c in (
            (-96, -190, 27),
            (-40, -220, 25),
            (-46, -150, 25),
            (20, -190, 28),
            (76, -160, 21),
            (70, -234, 19),
        )
    )
    sur_cou = "".join(
        forme(
            lisse(
                [
                    (
                        px + 17 * math.cos(q) * r.uniform(0.7, 1.2) + (-9) ** (i % 2) * 1.0,
                        py + 19 * math.sin(q) * r.uniform(0.7, 1.2),
                    )
                    for q in [j * math.pi / 3 for j in range(6)]
                ]
            ),
            tache,
        )
        for i, (px, py, _) in enumerate(
            le_long([(100, -260), (130, -300), (136, -200 - cou * 0.6), (140, -170 - cou)], max(3, int(cou / 62)))
        )
    )
    return groupe(
        *(forme(fuseau([(a, -130), (a + 4, -60), (a, 0)], 40, 28, 25), "#e8a92e", trait=t) for a in (-86, 104)),
        ligne([(-148, -200), (-190, -150), (-182, -96)], ENCRE, 9) + forme(ovale(-182, -88, 13, 19), tache, trait=(ENCRE, 5)),
        forme(long, robe, ("#c9702a", "g", 0.5, 0.7), trait=t),
        groupe(sur_cou, dans=long),
        forme(corps, robe, ("#c9702a", "b", 0.7, 0.7), trait=t),
        groupe(taches, dans=corps),
        *(forme(fuseau([(a, -130), (a - 2, -60), (a, 0)], 44, 30, 28), robe, ("#c9702a", "b", 0.5), trait=t) + forme(bloc(a - 17, -17, 34, 19, 5), "#6d3420", trait=(ENCRE, 5)) for a in (-116, 74)),
        groupe(
            *(ligne([(a, -40), (a + 4, -86)], ENCRE, 13) + ligne([(a, -40), (a + 4, -84)], robe, 5) + forme(ovale(a + 4, -92, 11), "#6d3420", trait=(ENCRE, 5)) for a in (-18, 16)),
            forme(lisse([(-30, -28), (-78, -52), (-66, -14)]), robe, trait=(ENCRE, 6)),
            forme(lisse([(-40, 10), (-36, -44), (10, -58), (56, -36), (112, -2), (124, 32), (92, 50), (30, 44), (-20, 44)]), robe, ("#c9702a", "b", 0.5, 0.6), trait=t),
            forme(lisse([(74, -14), (112, -4), (126, 30), (94, 50), (64, 38)]), "#fbe3b0", trait=(ENCRE, 6)),
            forme(ovale(102, 10, 5), ENCRE),
            ligne([(118, 32), (96, 36), (76, 28)], ENCRE, 6),
            forme(ovale(18, -18, 17, 19), "#fffaf0", trait=(ENCRE, 6)) + forme(ovale(24, -17, 8, 10), ENCRE),
            *(ligne([(4 + i * 10, -36), (i * 11 - 2, -48)], ENCRE, 5) for i in range(3)),
            t=f"translate(134 {-222 - cou})",
        ),
        t=f"translate({x} {y}) scale({k})",
    )  # fmt: skip


def piece(x, y, l, h, papier_, fonce, *meubles):
    return groupe(
        forme(bloc(x, y, l, h), papier_, (fonce, "h", 0.5, 0.5)),
        *(ligne(f"M{a} {y}V{y + h}", fonce, 4, opacity=0.35) for a in range(int(x) + 40, int(x + l), 44)),
        forme(bloc(x, y + h - 22, l, 22), "#a86d3a", ("#5b3118", "b", 0.7)),
        *meubles,
        dans=bloc(x, y, l, h),
    )


def immeuble_coupe(plan):
    """La façade est ouverte : on voit chez tout le monde à la fois."""
    e6 = piece(370, 90, 480, 236, "#ffe0a0", "#e0a04a",
               forme(bloc(400, 190, 150, 120, 12), "#3fa3b8", ("#1f5f7a", "b", 0.8), trait=(ENCRE, 6)), forme(bloc(414, 160, 122, 60, 14), "#4fb8cb", trait=(ENCRE, 6)))  # fmt: skip
    lampe = lambda a, b, c: (
        ligne(f"M{a} {b}V{b + 40}", ENCRE, 5)
        + forme(f"M{a - 34} {b + 72}Q{a - 26} {b + 38} {a} {b + 38}T{a + 34} {b + 72}Z", c, trait=(ENCRE, 6))
        + halo(a, b + 90, 130, "#fff3b0", 0.7)
    )  # noqa: E731
    e6b = piece(870, 90, 380, 236, "#c9e2c4", "#6da08a", lampe(1160, 90, "#e8433f"),
                forme(bloc(1090, 236, 130, 16), "#a86d3a", trait=(ENCRE, 6)), ligne("M1106 252V306M1204 252V306", ENCRE, 8),
                # la voisine arrose ses plantes, qui raccourcissent
                forme(bloc(900, 246, 58, 60, 6), "#b5552f", trait=(ENCRE, 6)), *(forme(fuseau([(928, 246), (928 + a, 200), (928 + a * 1.6, 160 + abs(a))], 8, 25, 3), "#4fae4a", trait=(ENCRE, 5)) for a in (-22, 0, 22)))  # fmt: skip
    e5 = piece(370, 346, 480, 300, "#f7b8a0", "#d9705a", lampe(450, 346, "#ffd23f"),
               forme(bloc(730, 430, 90, 110, 6), "#8fcbe0", trait=(ENCRE, 7)), ligne("M775 430V540M730 485H820", ENCRE, 5))  # fmt: skip
    e5b = piece(870, 346, 380, 300, "#a9d0e6", "#5b8fb8", forme(bloc(920, 520, 250, 104, 24), "#e8433f", ("#7a1628", "b", 0.8), trait=GRAS), forme(bloc(900, 560, 46, 66, 14), "#c9302f", trait=GRAS), forme(bloc(1144, 560, 46, 66, 14), "#c9302f", trait=GRAS),
                # le voisin a mis son casque de chantier
                forme(lisse([(1000, 560), (1006, 480), (1050, 470), (1094, 480), (1100, 560)]), "#3f6fa0", trait=(ENCRE, 6)), forme(ovale(1050, 440, 35, 36), "#e6ad84", trait=(ENCRE, 6)), forme("M1006 432Q1010 388 1050 386T1094 432Z", "#ffd23f", trait=(ENCRE, 6)), ligne("M998 434H1104", ENCRE, 8),
                *(forme(ovale(a, 446, 4.5), ENCRE) for a in (1038, 1062)), ligne([(1036, 462), (1050, 456), (1064, 462)], ENCRE, 5))  # fmt: skip
    e4 = piece(370, 666, 880, 300, "#d6c2e8", "#8f6fb0", lampe(560, 666, "#3fa3b8"),
               forme(bloc(960, 740, 200, 130, 10), "#6d3420", trait=GRAS), forme(bloc(976, 756, 150, 98, 8), "#97dccf", trait=(ENCRE, 6)))  # fmt: skip
    return "".join(
        [
            bandes(["#4fb8e0", "#7fcbe6", "#b5e1ea", "#e2efd2"], -40, 760, creux=16, graine=9),
            nuage(-30, 260, 300, "#fffaf0", ("#8fc7dc", "b", 0.6), graine=2, trait=GRAS, ventre=0.34),
            nuage(1320, 420, 290, "#fffaf0", ("#8fc7dc", "b", 0.6), graine=6, trait=GRAS, ventre=0.34),
            forme(bloc(334, 40, 952, 960), "#f2a06a", ("#b5562f", "d", 0.7), trait=GRAS),
            *(ligne(f"M{a} {b}h26", "#b5562f", 5) for a, b in ((342, 120), (342, 260), (342, 420), (342, 560), (1256, 180), (1256, 330), (1256, 500), (1256, 640))),
            e6, e6b, e5, e5b, e4,
            *(ligne(bloc(*b), ENCRE, 8) for b in ((370, 90, 480, 236), (870, 90, 380, 236), (370, 346, 480, 300), (870, 346, 380, 300), (370, 666, 880, 300))),
            # du cinquième au sixième, puis chez la voisine et ses plantes
            forme(lisse([(716, 320), (730, 358), (766, 340), (796, 362), (832, 336), (842, 318), (800, 306), (756, 312)]), "#6d3420", trait=(ENCRE, 6)),
            forme(poly([(836, 108), (868, 122), (892, 104), (884, 150), (904, 186), (880, 214), (890, 258), (862, 240), (838, 256), (842, 214), (822, 180), (840, 150)]), "#c9e2c4", trait=(ENCRE, 6)),
            girafe(652, 626, 220, 1.0),
            *(forme(ovale(a, b, c, c * 0.7), "#c9a27a", trait=(ENCRE, 4)) for a, b, c in ((560, 622, 13), (584, 626, 9), (822, 622, 11))),
            # la lessive du sixième, comme il se doit
            ligne([(1286, 560), (1450, 604), (1660, 580)], ENCRE, 6),
            *(forme(lisse([(a - b, 596), (a + b, 598), (a + b + 6, 700), (a, 706), (a - b - 4, 698)], tension=0.4), c, ("#17110e", "b", 0.3), trait=(ENCRE, 6)) + "".join(ligne(f"M{a + d} 584V606", "#c79a63", 9) for d in (-b + 10, b - 10)) for a, b, c in ((1356, 36, "#e8433f"), (1456, 44, CHAUX), (1556, 34, "#3fa3b8"))),
            # le toit
            forme(bloc(310, 14, 1000, 40, 6), "#8c3426", trait=GRAS),
            forme(bloc(1090, -40, 90, 56), "#c96a45", trait=GRAS),
        ]
    )  # fmt: skip


def affiche_girafe():
    fenetre = lambda x, y, c: (
        forme(bloc(x, y, 130, 150, 8), c, trait=GRAS)
        + ligne(f"M{x + 65} {y}V{y + 150}M{x} {y + 70}H{x + 130}", ENCRE, 6)
        + forme(bloc(x - 14, y + 150, 158, 18, 4), CHAUX, trait=(ENCRE, 6))
    )  # noqa: E731
    return "".join(
        [
            bandes(["#4fb8e0", "#7fcbe6", "#b5e1ea", "#e2efd2"], -40, 760, l=800, creux=16, graine=9),
            nuage(30, 220, 260, "#fffaf0", ("#8fc7dc", "b", 0.6), graine=2, trait=GRAS, ventre=0.34),
            girafe(296, 860, 520, 1.0),
            forme(bloc(110, 420, 580, 900), "#f2a06a", ("#b5562f", "d", 0.7), trait=GRAS),
            forme(bloc(84, 392, 632, 40, 6), "#8c3426", trait=GRAS),
            fenetre(180, 500, "#ffe58a"),
            fenetre(490, 500, "#8fcbe0"),
            fenetre(180, 740, "#8fcbe0"),
            fenetre(490, 740, "#ffe58a"),
            forme(ovale(556, 600, 26, 28), "#e6ad84", trait=(ENCRE, 6)) + forme("M530 594Q532 562 556 562T582 594Z", ENCRE) + forme(ovale(556, 616, 7, 9), ENCRE),
            forme(bloc(-40, 922, 900, 330), "#ffd23f", trait=GRAS),
            titre(["LA GIRAFE", "DU SIXIÈME"], ENCRE, bas=1136, maxi=122, serre=0.92),
        ]
    )  # fmt: skip


OEUVRES = [
    Oeuvre(fantasmagorie, affiche_fantasmagorie, ((0, 0, 1600), (560, 260, 900)), 4 / 3),
    Oeuvre(au_bord_du_lac, affiche_gertie, ((0, 0, 1600), (640, 130, 860))),
    Oeuvre(pasteque, affiche_pasteque, ((0, 0, 1600), (560, 150, 860))),
    Oeuvre(grand_prix, affiche_grand_prix, ((0, 0, 1600), (180, 380, 900))),
    Oeuvre(immeuble_coupe, affiche_girafe, ((0, 0, 1600), (380, 60, 860))),
]
