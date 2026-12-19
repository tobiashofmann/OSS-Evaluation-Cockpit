# Zeitlimit für API-Aufrufe und CI-Jobs, damit die Auswertung nicht hängt

<!-- canvas-meta: branch=fix/api-timeouts; lang=de; phase=final; created=2026-11-26; updated=2026-11-26 -->

![Action Canvas](fix-api-timeouts.png)

## Maßnahme
- Zeitlimit für API-Aufrufe

## Beschreibung
- 30 Sekunden je API-Aufruf, änderbar mit --timeout
- Zeitlimit in CI: 30 Minuten Auswertung, 15 Minuten Prüfung und Deployment
- Ziel: ein hängender Aufruf bricht ab, die Auswertung läuft weiter

## Hintergrund
- Ein Auswertungslauf blieb über 30 Minuten hängen
- Der Code setzte kein eigenes Zeitlimit für API-Aufrufe

## Mehrwert
- Hängende Aufrufe kosten höchstens 30 Sekunden
- Lokaler Server und CI werden nicht dauerhaft blockiert

## Stakeholder
- Beteiligt: Projektverantwortlicher (Entwickler)
- Betroffen: Nutzer der Auswertung, CI-Läufe

## IT
- GitHub- und GitLab-Anbindung, npm, OSV, Scorecard (src/providers)
- Auswertungs-CLI (src/cli)
- GitHub Actions (.github/workflows)

## Kritische Erfolgsfaktoren
- Gültige langsame Aufrufe werden nicht abgebrochen
- Eine Überschreitung gilt nie als nicht erfüllt

## Ressourcen
- Personal: wenige Stunden
- Kosten: keine neuen Kosten oder Abhängigkeiten

## Umsetzung
- Zeitlicher Horizont: 1/5 – Innerhalb weniger Stunden umgesetzt
- Komplexität: 2/5 – Betrifft alle Netzwerkaufrufe an einer Stelle
- Kosten: 1/5 – Keine neuen Kosten oder Abhängigkeiten
- Risiko: 2/5 – CI-Zeitlimits noch nicht auf GitHub geprüft

## Erforderliche Aktivitäten zur Umsetzung
- [x] Zeitlimit, Option, CI, Tests, Doku — KI — vor dem Merge
- [x] Echte Läufe mit und ohne Überschreitung — KI — vor dem Merge
- [x] Prüfen und mergen — Projektverantwortlicher — vor dem Merge
- [ ] CI-Läufe auf GitHub beobachten — Projektverantwortlicher — nach dem Merge

## Offene Punkte
