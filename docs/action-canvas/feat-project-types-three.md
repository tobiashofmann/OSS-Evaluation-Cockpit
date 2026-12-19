# Drei Projekttypen: Komponente, Werkzeug und Orientierung

<!-- canvas-meta: branch=feat/project-types-three; lang=de; phase=final; created=2026-11-26; updated=2026-11-26 -->

![Action Canvas](feat-project-types-three.png)

## Maßnahme
- Drei Projekttypen

## Beschreibung
- „development“ wird in component und tooling aufgeteilt
- Entscheidende Frage: Wird Code des Projekts ausgeliefert?
- Lizenzprüfung nur für Komponenten
- Ziel: Regeln passend zur Verwendung zuordnen

## Hintergrund
- Werkzeuge und Laufzeiten dürfen Lizenzen haben, die nicht relevant sind
- Bibliotheken werden ausgeliefert, ihre Lizenz ist wichtig

## Mehrwert
- Werkzeuge werden nicht an der Lizenz-Liste gemessen
- Komponenten bleiben streng geprüft

## Stakeholder
- Beteiligt: Projektverantwortlicher (Entwickler)
- Betroffen: Nutzer des Cockpits und der Auswertung

## IT
- Konfiguration und Schemas (config/)
- Regel-Engine, Server und Weboberfläche (src/)

## Kritische Erfolgsfaktoren
- Alle Projekte sind richtig eingeordnet
- Alte gespeicherte Typen stören die Oberfläche nicht

## Ressourcen
- Personal: wenige Stunden
- Kosten: keine neuen Kosten oder Abhängigkeiten

## Umsetzung
- Zeitlicher Horizont: 1/5 – Innerhalb weniger Stunden umgesetzt
- Komplexität: 2/5 – Umbenennung in Konfiguration, Code und Doku
- Kosten: 1/5 – Keine neuen Kosten oder Abhängigkeiten
- Risiko: 2/5 – repos.json mit altem Typ wird abgelehnt

## Erforderliche Aktivitäten zur Umsetzung
- [x] Typen, Regeln, Einordnung, Texte, Doku — KI — vor dem Merge
- [x] Echten Lauf und Oberfläche prüfen — KI — vor dem Merge
- [x] Prüfen und mergen — Projektverantwortlicher — vor dem Merge
- [ ] Neu auswerten — Projektverantwortlicher — nach dem Merge

## Offene Punkte
