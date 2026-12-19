# Homepage des Cockpits auf GitHub Pages mit Qualitätsberichten

<!-- canvas-meta: branch=feat/homepage; lang=de; phase=final; created=2026-12-18; updated=2026-12-18 -->

![Action Canvas](feat-homepage.png)

## Maßnahme
- Homepage mit Qualitätsberichten

## Beschreibung
- Homepage, Schnellstart und Dokumente mit VitePress (en, de, pt-BR)
- Die App liegt unter /app/, die Berichte unter /reports/
- Berichte: Allure, Testabdeckung, SBOM mit Lizenzen
- Ziel: Projekt und Qualität sind öffentlich nachvollziehbar

## Hintergrund
- Bisher zeigt GitHub Pages nur die App, ohne Erklärung
- Vorbild ist die Website von abap-unit-mutation-testing

## Mehrwert
- Einstieg für neue Nutzer ohne Blick ins Repository
- Testtrend und kritische Lizenzen auf einen Blick

## Stakeholder
- Beteiligt: Auftraggeber, KI
- Betroffen: Besucher der Website, Mitwirkende

## IT
- VitePress 1.6, Allure 3, spdx-license-list (nur Entwicklung)
- GitHub Actions und GitHub Pages (deploy.yml, ci.yml)

## Kritische Erfolgsfaktoren
- Veröffentlicht wird nur, wenn alle Prüfungen bestehen
- Kein Tracking: Google Analytics wird aus Allure entfernt
- Die Seite läuft auch nach einem Umzug des Repositorys

## Ressourcen
- KI, keine Kosten, vier neue Entwicklungspakete

## Umsetzung
- Zeitlicher Horizont: 1/5 – wenige Stunden
- Komplexität: 2/5 – drei getrennt gebaute Teile in einer Seite
- Kosten: 1/5 – keine, GitHub Pages ist vorhanden
- Risiko: 2/5 – Deployment erst auf GitHub endgültig prüfbar

## Erforderliche Aktivitäten zur Umsetzung
- [x] Website, Berichte und Workflow bauen — KI — nächster Schritt
- [x] Fertige Seite lokal im Browser prüfen — KI — vor dem Merge
- [x] Texte und Aufbau freigeben — Auftraggeber — vor dem Merge
- [ ] Pages-Quelle „GitHub Actions“ einstellen — Auftraggeber — vor Go-live

## Offene Punkte
