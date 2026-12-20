# Nächste Schritte je Projekt: Was fehlt bis zur blauen oder grünen Bewertung

<!-- canvas-meta: branch=feat/next-steps; lang=de; phase=final; created=2026-12-20; updated=2026-12-20 -->

![Action Canvas](feat-next-steps.png)

## Maßnahme
- Nächste Schritte bis Blau oder Grün

## Beschreibung
- Info-Button neben dem Score öffnet bei Gelb und Rot die Liste der Aufgaben
- Getrennt nach Blau und zusätzlich Grün, nach Komplexität gruppiert, einfachste zuerst
- Jede Aufgabe mit allgemeiner Komplexität: niedrig, mittel oder hoch
- Ziel: auf einen Blick sehen, was für eine bessere Bewertung zu tun ist

## Hintergrund
- Die Ergebnisse zeigen, was fehlschlägt, aber nicht, was für einen besseren Status genügt
- Der Aufwand der Aufgaben ist nicht erkennbar

## Mehrwert
- Einfache Verbesserungen sind sofort zu finden
- Toleranzen sind eingerechnet: nur so viele Aufgaben wie nötig

## Stakeholder
- Beteiligt: Projektverantwortlicher (Entwickler)
- Betroffen: alle, die die Projektseite nutzen

## IT
- src/core: Berechnung der Aufgaben aus dem letzten Testlauf
- config/config.json: Komplexität je Regel
- Vue-Oberfläche: NextSteps auf der Projektseite

## Kritische Erfolgsfaktoren
- Einstufung der Komplexität ist nachvollziehbar
- Aufgaben sind ohne Vorwissen verständlich

## Ressourcen
- Personal: wenige Stunden (KI)
- Kosten: keine

## Umsetzung
- Zeitlicher Horizont: 1/5 – wenige Stunden
- Komplexität: 2/5 – kleine Berechnung, Texte für 49 Regeln
- Kosten: 1/5 – keine neuen Kosten oder Abhängigkeiten
- Risiko: 1/5 – Status und Score bleiben unverändert

## Erforderliche Aktivitäten zur Umsetzung
- [x] Berechnung, Anzeige und Texte en/de/pt-BR — KI — nächster Schritt
- [x] Tests, Testtabelle, RULES.md, UI-DESIGN.md — KI — vor dem Merge
- [x] Einstufungen prüfen und freigeben — Projektverantwortlicher — vor dem Merge
- [x] Merge nach main — Projektverantwortlicher — vor dem Merge
