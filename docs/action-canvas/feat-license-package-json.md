# Lizenzregel: package.json ersatzweise lesen und ISC erlauben

<!-- canvas-meta: branch=feat/license-package-json; lang=de; phase=ongoing; created=2026-12-19; updated=2026-12-19 -->

![Action Canvas](feat-license-package-json.png)

## Maßnahme
- Lizenz aus der package.json lesen

## Beschreibung
- Erkennt GitHub oder GitLab keine Lizenz, zählt die Angabe in der package.json
- ISC ist neben MIT und Apache 2.0 erlaubt
- Schlägt die Regel fehl, nennt sie die gefundene Lizenz
- Ziel: Projekte mit erlaubter Lizenz fallen nicht mehr durch

## Hintergrund
- cap-mcp-plugin nutzt Apache 2.0, GitHub erkennt die Datei aber nicht
- Die Regel ist verpflichtend, ein falsches Ergebnis macht das Projekt rot

## Mehrwert
- Weniger falsche Ergebnisse bei der Lizenz
- Der Grund steht direkt beim Ergebnis

## Stakeholder
- Beteiligt: Projektverantwortlicher (Entwickler)
- Betroffen: alle, die Ergebnisse lesen, und die bewerteten Projekte

## IT
- GitHub- und GitLab-API: Datei package.json, nur lesend
- config/config.json, RULES.md

## Kritische Erfolgsfaktoren
- Eine von der Plattform erkannte Lizenz hat immer Vorrang
- Der Text der Lizenzdatei wird nicht ausgewertet

## Ressourcen
- Personal: wenige Stunden (KI)
- Kosten: höchstens ein zusätzlicher API-Aufruf je betroffenem Projekt

## Umsetzung
- Zeitlicher Horizont: 1/5 – wenige Stunden
- Komplexität: 1/5 – eine Regel und ihre Texte
- Kosten: 1/5 – keine neuen Kosten oder Abhängigkeiten
- Risiko: 2/5 – Angabe in der package.json kann falsch sein

## Erforderliche Aktivitäten zur Umsetzung
- [x] Regel, Konfiguration und Texte anpassen — KI — nächster Schritt
- [x] Tests, Testtabelle und RULES.md — KI — vor dem Merge
- [ ] Merge nach main — Projektverantwortlicher — vor dem Merge

## Offene Punkte
