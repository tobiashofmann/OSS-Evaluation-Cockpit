# ADRs auf die Architektur beschränken und ihre Gründe festhalten

<!-- canvas-meta: branch=feat/architecture-adrs; lang=de; phase=final; created=2026-12-18; updated=2026-12-18 -->

![Action Canvas](feat-architecture-adrs.png)

## Maßnahme
- ADRs nur noch für die Architektur

## Beschreibung
- 17 statt 30 ADRs, neu nummeriert ab 001
- Reine Regel-Logs entfernt, überlappende ADRs zusammengeführt
- Gründe für TypeScript, Vue, UI5, Design Tokens und Octokit ergänzt
- Ziel: Wer neu ist, versteht, warum die App so gebaut ist

## Hintergrund
- Die ADRs waren zum Logbuch der Entwicklung geworden
- Die Gründe für den Stack fehlten dagegen weitgehend

## Mehrwert
- Schneller Einstieg: weniger und aktuelle Dokumente
- Keine Ketten aus „ersetzt“ und „ergänzt“ mehr

## Stakeholder
- Beteiligt: Auftraggeber, KI
- Betroffen: alle, die am Code mitarbeiten

## IT
- Markdown in adr/, README, RULES.md, CLAUDE.md
- Verweise in Code-Kommentaren, Schemas und Tests

## Kritische Erfolgsfaktoren
- Keine Begründung geht verloren: Regelgründe stehen in RULES.md
- Kein Verweis zeigt auf eine falsche Nummer

## Ressourcen
- KI, keine Kosten, keine neue Abhängigkeit

## Umsetzung
- Zeitlicher Horizont: 1/5 – wenige Stunden
- Komplexität: 2/5 – viele Verweise in rund 50 Dateien
- Kosten: 1/5 – keine
- Risiko: 1/5 – nur Doku und Kommentare, kein Programmverhalten

## Erforderliche Aktivitäten zur Umsetzung
- [x] ADRs sichten und Liste abstimmen — KI, Auftraggeber — nächster Schritt
- [x] ADRs überarbeiten, zusammenführen, nummerieren — KI — vor dem Merge
- [x] Verweise anpassen, Regelgründe in RULES.md ergänzen — KI — vor dem Merge
- [x] Durchsicht und Freigabe — Auftraggeber — vor dem Merge

## Offene Punkte
