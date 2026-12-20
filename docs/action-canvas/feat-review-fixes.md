# Korrekturen aus dem Code Review des gesamten Stands von main

<!-- canvas-meta: branch=feat/review-fixes; lang=de; phase=final; created=2026-12-20; updated=2026-12-20 -->

![Action Canvas](feat-review-fixes.png)

## Maßnahme
- Korrekturen aus dem Code Review

## Beschreibung
- Notizen: kein Hänger, kein Speichern im falschen Projekt
- Verlorene Auswertungen enden als fehlgeschlagen
- Kleinere Fehler in CLI, Server, rule26 und CI behoben

## Hintergrund
- Das Code Review von main fand 14 Punkte
- Zwei davon betreffen Datenverlust oder einen hängenden Browser

## Mehrwert
- Notizen gehen beim Projektwechsel nicht mehr verloren
- Tippfehler in der CLI starten keine volle Auswertung mehr
- Mehr Zeitreserve für die Auswertung in CI

## Stakeholder
- Beteiligt: Projektverantwortlicher (Entwickler)
- Betroffen: Nutzer der App und der Auswertung

## IT
- Vue-App, lokaler Server, CLI (src/)
- GitHub Actions (.github/workflows)

## Kritische Erfolgsfaktoren
- Bestehende Notizen werden unverändert dargestellt
- Die fixierten Actions entsprechen den bisherigen Versionen

## Ressourcen
- Personal: wenige Stunden
- Kosten: keine neuen Kosten oder Abhängigkeiten

## Umsetzung
- Zeitlicher Horizont: 1/5 – Innerhalb weniger Stunden umgesetzt
- Komplexität: 2/5 – Viele kleine, voneinander unabhängige Stellen
- Kosten: 1/5 – Keine neuen Kosten oder Abhängigkeiten
- Risiko: 2/5 – Workflows laufen erst nach dem Push auf GitHub

## Erforderliche Aktivitäten zur Umsetzung
- [x] Korrekturen, Tests, Doku — KI — vor dem Merge
- [x] Prüfen und mergen — Projektverantwortlicher — vor dem Merge
- [ ] CI-Läufe auf GitHub beobachten — Projektverantwortlicher — nach dem Merge

## Offene Punkte
- Ab etwa 100 Projekten begrenzt das API-Limit von GitHub
