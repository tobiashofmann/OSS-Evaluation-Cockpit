# Projekte per Tag Entwicklungsprojekten oder Abteilungen zuordnen und gesammelt bewerten

<!-- canvas-meta: branch=feat/project-tags; lang=de; phase=final; created=2026-12-18; updated=2026-12-18 -->

![Action Canvas](feat-project-tags.png)

## Maßnahme
- Tags für Projekte mit Gesamtstatus

## Beschreibung
- Optionale Tags je Projekt (z. B. Entwicklungsprojekt, Abteilung)
- Tag-Filter in der Projektliste
- Neuer Bereich „Tags“: Kachel je Tag mit Gesamtstatus, Tag-Seite wie die Projektliste
- Tags an Projekt und Tag-Seite zuordnen, entfernen oder ganz löschen
- Ziel: auf einen Blick sehen, wie es um Projekt X und Projekt Y steht

## Hintergrund
- Bewertet wird bisher nur je Repository
- Wer viele Repos für ein Vorhaben nutzt, braucht eine Sicht pro Vorhaben

## Mehrwert
- Status je Entwicklungsprojekt oder Abteilung auf einen Blick
- Mehrere Tags nebeneinander vergleichen (Kacheln, Tabs)
- Zuordnung ohne Handarbeit in Dateien (lokaler Server)

## Stakeholder
- Beteiligt: Projektverantwortlicher (Entwickler)
- Betroffen: Leser der Ergebnisse (lokal und GitHub Pages)

## IT
- config/repos.json (Feld tags) und Schema, data/index.json
- Lokaler Server: neue Tag-Endpunkte (src/server/app.ts)
- Vue-Oberfläche: Tags-Bereich, Tag-Seite, Tag-Tabs, Filter
- ADR-027, Texte en/de/pt-BR, Tests

## Kritische Erfolgsfaktoren
- Gesamtstatus verständlich: schlechtester getesteter Status
- Bestehende Ansichten bleiben unverändert
- Funktioniert auch schreibgeschützt auf GitHub Pages

## Ressourcen
- Personal: etwa ein bis zwei Tage (KI)
- Kosten: keine neuen Abhängigkeiten oder Kosten

## Umsetzung
- Zeitlicher Horizont: 2/5 – wenige Tage
- Komplexität: 3/5 – Datenmodell, API, zwei neue Seiten, Nav-Tabs
- Kosten: 1/5 – keine neuen Kosten oder Abhängigkeiten
- Risiko: 2/5 – optionales Feld, bestehende Ansichten bleiben gleich

## Erforderliche Aktivitäten zur Umsetzung
- [x] Tags in repos.json, Schema, index.json und Gesamtstatus in src/core — KI — nächster Schritt
- [x] Schreib-API für Tags am Projekt und am Tag — KI — nächster Schritt
- [x] Tag-Filter, Tags-Bereich, Tag-Seite, Tag-Tabs, Texte en/de/pt-BR — KI — nächster Schritt
- [x] Tests, Testtabelle, ADR-027, UI-DESIGN.md — KI — vor dem Merge
- [x] Tag-Dialog im Browser durchklicken (Eingabe, Vorschläge) — Projektverantwortlicher — vor dem Merge
- [ ] Review und Merge nach main — Projektverantwortlicher — vor dem Merge
