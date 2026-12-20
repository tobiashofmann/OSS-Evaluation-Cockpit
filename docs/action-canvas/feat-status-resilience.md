# Puffer des Status: Wie sicher ist eine grüne oder blaue Bewertung

<!-- canvas-meta: branch=feat/status-resilience; lang=de; phase=final; created=2026-12-20; updated=2026-12-20 -->

![Action Canvas](feat-status-resilience.png)

## Maßnahme
- Puffer bei grünem und blauem Status

## Beschreibung
- Unter dem Status steht, wie viele Checks noch fehlschlagen dürfen
- Getrennt nach optional und informativ
- „Knapp“, wenn ein weiterer Fehlschlag den Status ändert
- Auf der Projektseite und in der Projektliste, erklärt in der Legende
- Ziel: erkennen, wie sicher ein erreichter Status ist

## Hintergrund
- Grün oder Blau zeigt nicht, wie knapp der Status erreicht wurde
- Sind alle Ausnahmen ausgeschöpft, genügt ein Fehlschlag für einen schlechteren Status

## Mehrwert
- Gefährdete Projekte fallen auf, bevor ihr Status sinkt
- Aktuell sind 8 von 20 grünen und blauen Projekten knapp

## Stakeholder
- Beteiligt: Projektverantwortlicher (Entwickler)
- Betroffen: alle, die Projekte anhand des Status beurteilen

## IT
- src/core: Berechnung aus den gespeicherten Testläufen
- Vue-Oberfläche: StatusBuffer, Projektseite, Projektliste, Legende

## Kritische Erfolgsfaktoren
- Ohne Erklärung verständlich
- Nicht mit dem Status selbst zu verwechseln

## Ressourcen
- Personal: wenige Stunden (KI)
- Kosten: keine

## Umsetzung
- Zeitlicher Horizont: 1/5 – wenige Stunden
- Komplexität: 1/5 – kleine Berechnung, eine neue Anzeige
- Kosten: 1/5 – keine neuen Kosten oder Abhängigkeiten
- Risiko: 1/5 – Status, Score und Daten bleiben unverändert

## Erforderliche Aktivitäten zur Umsetzung
- [x] Berechnung, Anzeige und Texte en/de/pt-BR — KI — nächster Schritt
- [x] Tests, Testtabelle, UI-DESIGN.md — KI — vor dem Merge
- [x] Im Browser ansehen und freigeben — Projektverantwortlicher — vor dem Merge
- [x] Merge nach main — Projektverantwortlicher — vor dem Merge
