# Testsuite je Projekttyp: welche Checks für Komponente, Werkzeug und Orientierung gelten

<!-- canvas-meta: branch=feat/rule-type-tiles; lang=de; phase=ongoing; created=2026-12-22; updated=2026-12-22 -->

![Action Canvas](feat-rule-type-tiles.png)

## Maßnahme
- Testsuite nach Projekttyp filtern

## Beschreibung
- Tabs: Alle, Komponente, Werkzeug, Orientierung, je mit Anzahl der Checks
- Der Tab filtert die Tabelle der Checks
- Darunter: Anzahl je Check-Typ mit Auswirkung auf den Status
- Ersetzt die großen Kacheln je Check-Typ (weniger Platz)
- Ziel: auf einen Blick sehen, was für einen Projekttyp geprüft wird

## Hintergrund
- Die Projekttypen standen nur in einer Spalte der Tabelle
- Projekttypen sind keine Varianten (ADR-013): der Typ filtert Suite und jede Variante

## Mehrwert
- Sichtbar, was ein Projekttyp prüft: Komponente 48, Werkzeug 45, Orientierung 25 Checks
- Ein Klick statt Durchsuchen der Spalte Projekttypen
- Kompakter: Projekttyp und Check-Typen in einem Block

## Stakeholder
- Beteiligt: Projektverantwortlicher (Entwickler)
- Betroffen: alle, die die Testsuite lesen oder Varianten zusammenstellen

## IT
- Vue-Oberfläche: Seite Testsuite (src/ui/pages/RulesPage.vue)
- Filterlogik in src/ui/logic.ts, Texte en/de/pt-BR

## Kritische Erfolgsfaktoren
- Nicht mit Varianten oder dem Status zu verwechseln
- Per Tastatur bedienbar, auch im dunklen Design lesbar

## Ressourcen
- Personal: wenige Stunden (KI)
- Kosten: keine

## Umsetzung
- Zeitlicher Horizont: 1/5 – wenige Stunden
- Komplexität: 1/5 – ein Filter als Tabs auf einer Seite
- Kosten: 1/5 – keine neuen Kosten oder Abhängigkeiten
- Risiko: 1/5 – nur Anzeige, Regeln und Daten bleiben unverändert

## Erforderliche Aktivitäten zur Umsetzung
- [x] Filterlogik, Kacheln und Texte en/de/pt-BR — KI — nächster Schritt
- [x] Tests, Testtabelle, UI-DESIGN.md — KI — vor dem Merge
- [ ] Im Browser ansehen und freigeben — Projektverantwortlicher — vor dem Merge
- [ ] Merge nach main — Projektverantwortlicher — vor dem Merge
