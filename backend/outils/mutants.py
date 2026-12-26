"""Casse volontairement la logique, une faute à la fois, et vérifie que les tests le voient. Il faut `blood` dans le PATH."""
import os, shutil, subprocess, tempfile
racine = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
copie = os.path.join(tempfile.gettempdir(), "sousoutoon-mutants")
MUTANTS = [
  ("tirage.blood", " && !vus[r] && e[r] == ecart", " && e[r] == ecart", "déjà vus repris"),
  ("tirage.blood", "{ n / 2 }", "{ n * 0 }", "aucun écart entre cycles"),
  ("tirage.blood", "permis[alea.below(permis.len())], cycle }", "permis[0], cycle }", "toujours le premier"),
  ("tirage.blood", "for k in 0..std.num.min(ecart, passages.len() - place) {", "for k in 0..0 {", "écart avec la suite prévue ignoré"),
  ("tirage.blood", "for p in passages[0..place] { en_cours", "for p in passages { en_cours", "cycle en cours pris dans l'avenir"),
  ("tirage.blood", " && r != precedent && !vus[r]", " && !vus[r]", "même titre enchaîné sur une chaîne"),
  ("tirage.blood", " && !(sans_reserves && reserves[r])", "", "titres prévus en face repris à la naissance"),
  ("tirage.blood", "for sans_reserves in [true, false] {", "for sans_reserves in [true] {", "faute d'autre, un titre réservé tiré hors de son cycle"),
  ("tirage.blood", "if libres[r] && e[r] == large]", "if libres[r]]", "faute de mieux, n'importe lequel"),
  ("tirage.blood", "while vus_au_cycle(passages, n, cycle)[rang] { cycle += 1 }", "", "faute de mieux, deux fois au cycle"),
  ("grille.blood", "fin_ms: maintenant_ms, couper_a: .None", "fin_ms: if journal.is_empty() { maintenant_ms } else { journal[journal.len() - 1].fin_ms }, couper_a: .None", "rattrapage en rafale"),
  ("grille.blood", "if p.debut_ms != journal[s.gardes - 1].fin_ms || duree != p.fin_ms - p.debut_ms { break }", "if duree == -7 { break }", "retraits et trous ignorés"),
  ("grille.blood", "journal[bas - 1].fin_ms <= t", "journal[bas - 1].fin_ms < t", "borne de fin"),
  ("grille.blood", " || s.gardes + s.ajouts.len() < s.en_cours + 1 + pol.minimum", "", "minimum ignoré"),
  ("grille.blood", "s.fin_ms < but_ms || ", "", "horizon ignoré"),
  ("grille.blood", "if maintenant_ms < HORLOGE_MIN_MS { fail .HorlogeFausse }", "", "horloge non vérifiée"),
  ("grille.blood", "std.rand.splitmix_word(graine, seq)", "graine", "aléa figé"),
  ("grille.blood", "[m.item for m in f if m.titre.rang == titre.rang]\n    let avant: Vec<Trace> = [m.item for m in f[0..place] if m.titre.rang == titre.rang]",
   "[m.item for m in f if m.titre.rang == titre.rang && m.chaine == chaine]\n    let avant: Vec<Trace> = [m.item for m in f[0..place] if m.titre.rang == titre.rang && m.chaine == chaine]", "épisodes vus en face oubliés"),
  ("grille.blood", "if m.debut_ms < debut_ms + c.longueurs[m.titre.rang] {", "if m.debut_ms <= debut_ms {", "suite prévue en face ignorée"),
  ("grille.blood", "if suites[chaine].gardes > 0 { return l }", "", "titres réservés à chaque prolongement"),
  ("grille.blood", "while assez && premier_doublon(chaines, suites)", "while false && premier_doublon(chaines, suites)", "doublon déjà écrit gardé"),
  ("grille.blood", "(q.debut_ms == p.debut_ms && j < i)", "false", "doublon à la même heure gardé"),
  ("grille.blood", "m.fin_ms = std.num.min(m.fin_ms, suites[i].fin_ms)", "", "le titre coupé reste pris"),
  ("grille.blood", "if k < suites[j].gardes { raccourcir", "if k > suites[j].gardes { raccourcir", "l'autre chaîne jamais refaite"),
  ("grille.blood", "let i = plus_courte(suites)", "let i: u64 = if manque(suites[0], but_ms, pol) { 0 } else { 1 }", "tirages hors de l'ordre des heures"),
  ("grille.blood", "} else { permis = [true for _r in 0..c.nombre()] }", "}", "antenne vide plutôt qu'un doublon"),
  ("catalogue.blood", "ordre.sort_by { (a: u64, b: u64) -> Ordering => titres[a].id.cmp(titres[b].id) }", "", "catalogue non trié"),
  ("catalogue.blood", "longueur = std.num.max(longueur, bons[k].duree_ms)", "longueur = bons[0].duree_ms", "plus long épisode oublié"),
]
for f, avant, apres, nom in MUTANTS:
    shutil.rmtree(copie, ignore_errors=True); os.makedirs(copie)
    shutil.copytree(f"{racine}/programmation", f"{copie}/programmation")
    open(f"{copie}/workspace.blood", "w").write('Workspace { members: ["programmation"] }\n')
    p = f"{copie}/programmation/{f}"; s = open(p).read()
    assert s.count(avant) == 1, (nom, s.count(avant))
    open(p, "w").write(s.replace(avant, apres))
    subprocess.run(["blood", "pkg", "lock"], cwd=copie, capture_output=True)
    r = subprocess.run(["blood", "test", "programmation", "--release"], cwd=copie, capture_output=True, text=True)
    fin = (r.stdout + r.stderr).strip().splitlines()
    tue = " failed=0 " not in fin[-1] and " refused=0" in fin[-1]
    print(("TUÉ    " if tue else "SURVIT ") + nom + " | " + fin[-1])
shutil.rmtree(copie, ignore_errors=True)
