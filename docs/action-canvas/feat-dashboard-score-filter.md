# Verständliche Bewertung, kompakte Score-Kachel, nur gewertete Fehlschläge und übersichtliche Filter

<!-- canvas-meta: branch=feat/dashboard-score-filter; lang=de; phase=final; created=2026-12-19; updated=2026-12-19 -->

![Action Canvas](feat-dashboard-score-filter.png)

## Maßnahme
- Übersichtliche Kacheln und Filter

## Beschreibung
- Score je Projekt zeigt 10 Projekte: neueste, beste, mittlere oder schlechteste
- Start mit den neuesten Ergebnissen
- Legende erklärt die vier Status und den Score
- Score: 100 % heißt, alles für „Bestanden“ Nötige ist erfüllt
- Statusring filtert die Ansicht, mehrere Status kombinierbar, mit Zurücksetzen
- Ergebnisse: Projekte in einer Tabelle mit Checkboxen auswählen statt über viele Chips
- Häufigste Fehlschläge ohne Regeln ohne Wertung
- Ziel: Bewertung ohne Vorwissen verstehen, das Wichtige auf einen Blick, auch bei vielen Projekten

## Hintergrund
- Grüne Projekte hatten unter 100 %, die Farben waren nicht erklärt
- Bei 72 Projekten war die Score-Kachel viel zu lang
- Regeln ohne Wertung verdeckten die wichtigen Fehlschläge

## Mehrwert
- Kacheln bleiben bei jeder Projektzahl gleich kompakt
- Beste und schlechteste Projekte sind schnell zu finden

## Stakeholder
- Beteiligt: Projektverantwortlicher (Entwickler)
- Betroffen: alle, die die Projektseite oder eine Tag-Seite nutzen

## IT
- src/core: Score aus Ergebnissen und Toleranzen, gespeichert in data/
- Vue-Oberfläche: ProjectCards, DonutChart, ProjectFilterDialog

## Kritische Erfolgsfaktoren
- Auswahl ist ohne Erklärung verständlich
- Passt auf schmale Bildschirme

## Ressourcen
- Personal: wenige Stunden (KI)
- Kosten: keine

## Umsetzung
- Zeitlicher Horizont: 1/5 – wenige Stunden
- Komplexität: 2/5 – mehrere Seiten und neue Score-Berechnung
- Kosten: 1/5 – keine neuen Kosten oder Abhängigkeiten
- Risiko: 2/5 – Prozentwerte ändern sich, Status bleibt gleich

## Erforderliche Aktivitäten zur Umsetzung
- [x] Auswahl und Filter umsetzen, Texte en/de/pt-BR — KI — nächster Schritt
- [x] Statusring als Filter auf Projekt- und Tag-Seite — KI — nächster Schritt
- [x] Projektauswahl als Dialog auf der Seite Ergebnisse — KI — nächster Schritt
- [x] Legende und neuer Score, gespeicherte Läufe ergänzt — KI — nächster Schritt
- [x] Tests, Testtabelle, UI-DESIGN.md — KI — vor dem Merge
- [x] Im Browser ansehen und freigeben — Projektverantwortlicher — vor dem Merge
- [x] Merge nach main — Projektverantwortlicher — vor dem Merge
