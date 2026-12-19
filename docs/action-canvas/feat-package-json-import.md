# Abhängigkeiten aus einer package.json per Assistent als Projekte übernehmen und einem Tag zuordnen

<!-- canvas-meta: branch=feat/package-json-import; lang=de; phase=final; created=2026-12-18; updated=2026-12-18 -->

![Action Canvas](feat-package-json-import.png)

## Maßnahme
- Import von Projekten aus package.json

## Beschreibung
- package.json hochladen, Assistent führt durch die Schritte
- Abhängigkeiten werden über die npm-Registry ihren Repositories zugeordnet
- Auswahl je Abhängigkeit, je Art (deps, devDeps, optional, peer) oder keine; Standard: nur deps
- Optional Tag vergeben: Name wird vorgeschlagen und ist überschreibbar, dazu bestehende Tags
- Ziel: alle Open-Source-Abhängigkeiten eines Projekts mit wenigen Klicks bewerten

## Hintergrund
- Projekte müssen bisher einzeln per URL angelegt werden
- Die Liste der genutzten Pakete steht schon in der package.json

## Mehrwert
- Alle Abhängigkeiten eines Projekts in einem Schritt statt einzeln
- Monorepos werden zu einem Projekt zusammengefasst
- Mit Tag direkt als Gruppe mit Gesamtstatus sichtbar

## Stakeholder
- Beteiligt: Projektverantwortlicher (Entwickler)
- Betroffen: Teams, die die Abhängigkeiten ihres Projekts prüfen

## IT
- npm-Registry (registry.npmjs.org/<paket>/latest), nur lesend, ohne Token
- Lokaler Server: neue Import-Endpunkte; config/repos.json
- Vue-Oberfläche: Assistent (ui5-wizard) im Dialog

## Kritische Erfolgsfaktoren
- Paket wird zuverlässig seinem Repository zugeordnet
- Nicht importierbare Pakete werden mit Grund angezeigt
- Nur github.com und gitlab.com (Token-Sicherheit)

## Ressourcen
- Personal: etwa ein bis zwei Tage (KI)
- Kosten: keine neuen Abhängigkeiten oder Kosten

## Umsetzung
- Zeitlicher Horizont: 2/5 – wenige Tage
- Komplexität: 3/5 – Registry-Auflösung, Monorepos, Assistent mit vier Schritten
- Kosten: 1/5 – keine neuen Kosten oder Abhängigkeiten
- Risiko: 2/5 – nur lokaler Server; schreibt in einem Schritt, sonst nichts

## Erforderliche Aktivitäten zur Umsetzung
- [x] package.json lesen, Specs einordnen, Repo-Zuordnung, Tag-Vorschlag in src/core — KI — nächster Schritt
- [x] Server: Auflösen über npm-Registry und Import in einem Schreibvorgang — KI — nächster Schritt
- [x] Assistent: Datei, Auswahl, Tag, Übersicht; Texte en/de/pt-BR — KI — nächster Schritt
- [x] Tests, Testtabelle, ADR-028, UI-DESIGN.md, README — KI — vor dem Merge
- [x] Rückmeldungen umgesetzt: Upload-Fläche, Tag-Schritt, Zahlen, Reihenfolge der Tabs — KI — vor dem Merge
- [x] Assistent im Browser ausprobieren — Projektverantwortlicher — vor dem Merge
- [x] Merge nach main — Projektverantwortlicher — vor dem Merge
