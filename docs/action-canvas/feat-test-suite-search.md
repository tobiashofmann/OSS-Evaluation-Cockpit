# Volltextsuche auf der Testsuite-Seite nach Regelnummer, Name und Text

<!-- canvas-meta: branch=feat/test-suite-search; lang=de; phase=final; created=2026-12-18; updated=2026-12-18 -->

![Action Canvas](feat-test-suite-search.png)

## Maßnahme
- Volltextsuche auf der Testsuite-Seite

## Beschreibung
- Suchfeld über der Check-Tabelle, kombinierbar mit dem Filter nach Art
- Findet Regelnummer, Name, Beschreibung und Schwellwerte
- Regelnummer steht auch im Kopf der Check-Detailseite
- Ziel: einen Check ohne Blättern finden

## Hintergrund
- Die Testsuite hat 50 Checks; bisher gibt es nur einen Filter nach Art

## Mehrwert
- Checks sind über Nummer oder Stichwort sofort auffindbar

## Stakeholder
- Beteiligt: Projektverantwortlicher (Entwickler)
- Betroffen: alle, die Checks nachschlagen

## IT
- Vue-Oberfläche: Seite Testsuite (src/ui/pages/RulesPage.vue)

## Kritische Erfolgsfaktoren
- Eine Nummer findet genau diese Regel (5 findet nicht 50)
- Suche in der angezeigten Sprache

## Ressourcen
- Personal: unter einem Tag (KI)
- Kosten: keine

## Umsetzung
- Zeitlicher Horizont: 1/5 – Stunden
- Komplexität: 1/5 – ein Suchfeld und eine Filterfunktion
- Kosten: 1/5 – keine neuen Abhängigkeiten
- Risiko: 1/5 – nur Anzeige, keine Datenänderung

## Erforderliche Aktivitäten zur Umsetzung
- [x] Suche, Texte en/de/pt-BR, Tests, Doku — KI — nächster Schritt
- [x] Detailseite: Regelnummer im Kopf, Ergebnisse beim Blättern korrigiert — KI — vor dem Merge
- [x] Suche ausprobieren — Projektverantwortlicher — vor dem Merge
- [x] Merge nach main — Projektverantwortlicher — vor dem Merge
