# Fehlerbehebung: Klick auf eine Tabellenzeile öffnet die Detailseite

<!-- canvas-meta: branch=fix/table-row-click; lang=de; phase=final; created=2026-11-26; updated=2026-11-26 -->

![Action Canvas](fix-table-row-click.png)

## Maßnahme
- Klickbare Tabellenzeilen

## Beschreibung
- Klick oder Enter auf eine Zeile öffnet die Detailseite
- Gilt für alle Tabellen mit Detailseiten
- Ziel: nicht mehr genau auf den Namen klicken müssen

## Hintergrund
- Auf der Projektseite öffnete nur ein Klick auf den Namen die Detailseite

## Mehrwert
- Die ganze Zeile ist anklickbar
- Bedienung wie in den UI-Richtlinien beschrieben

## Stakeholder
- Beteiligt: Projektverantwortlicher (Entwickler)
- Betroffen: Nutzer der Weboberfläche

## IT
- Vue-Weboberfläche mit UI5 Web Components (src/ui)

## Kritische Erfolgsfaktoren
- Schaltflächen und Links in Zeilen behalten ihr eigenes Ziel
- Bedienung per Tastatur funktioniert

## Ressourcen
- Personal: wenige Stunden
- Kosten: keine neuen Kosten oder Abhängigkeiten

## Umsetzung
- Zeitlicher Horizont: 1/5 – Innerhalb weniger Stunden behoben
- Komplexität: 1/5 – Gleiches Muster in acht Dateien
- Kosten: 1/5 – Keine neuen Kosten oder Abhängigkeiten
- Risiko: 1/5 – Mit echten Mausklicks im Browser geprüft

## Erforderliche Aktivitäten zur Umsetzung
- [x] Zeilenklick in allen Tabellen korrigieren — KI — vor dem Merge
- [x] Klicks und Enter-Taste im Browser prüfen — KI — vor dem Merge
- [x] Prüfen und mergen — Projektverantwortlicher — vor dem Merge

## Offene Punkte
