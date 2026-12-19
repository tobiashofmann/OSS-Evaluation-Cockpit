# Schlankerer und vollständigerer Regelkatalog für alle Projekttypen

<!-- canvas-meta: branch=feat/rule-catalog; lang=de; phase=final; created=2026-11-27; updated=2026-11-27 -->

![Action Canvas](feat-rule-catalog.png)

## Maßnahme
- Regelkatalog bereinigen und ergänzen

## Beschreibung
- rule9 abschalten, rule37 löschen, rule24 auf Prio 0
- rule3 misst den Anteil offener Issues statt einer Anzahl
- rule11 ohne Parameter available
- Neue Regeln 42–49 aus öffentlichen Daten
- Ziel: weniger Doppelungen, aussagekräftigere Ergebnisse

## Hintergrund
- Mehrere Regeln überschnitten sich oder sagten wenig aus
- rule3 ließ große, aktive Projekte durchfallen
- Lizenz, Changelog, Bus-Faktor und Dokumentation fehlten

## Mehrwert
- Ergebnisse unabhängig von der Projektgröße
- Neue Risiken sichtbar: veraltetes Paket, Einzelperson, Fork
- Guidance-Projekte: Dokumentation, auch per README oder REUSE-Lizenz

## Stakeholder
- Beteiligt: Projektverantwortlicher (Entwickler)
- Betroffen: Nutzer der Auswertung und der Varianten

## IT
- Regeln und Provider (src/rules, src/providers)
- Konfiguration und Schemas (config/), Spezifikation RULES.md
- npm-Registry, GitHub- und GitLab-API

## Kritische Erfolgsfaktoren
- Bestehende Varianten und Ergebnisdateien bleiben gültig
- Keine spürbar höhere Zahl an API-Aufrufen

## Ressourcen
- Personal: etwa ein Tag
- Kosten: keine neuen Kosten oder Abhängigkeiten

## Umsetzung
- Zeitlicher Horizont: 1/5 – In Stunden erledigt
- Komplexität: 3/5 – Regeln, Provider, Schema, Texte in drei Sprachen
- Kosten: 1/5 – Keine neuen Kosten oder Abhängigkeiten
- Risiko: 2/5 – Ergebnisse ändern sich, rule37 fehlt in alten Läufen

## Erforderliche Aktivitäten zur Umsetzung
- [x] rule9, rule11, rule24, rule37, rule3 anpassen — AI — vor dem Merge
- [x] Neue Regeln 42–49 mit Tests — AI — vor dem Merge
- [x] Review und Merge — Projektverantwortlicher — vor dem Merge
- [ ] Auswertung mit echten Daten prüfen — Projektverantwortlicher — nach dem Merge

## Offene Punkte
- Zurückgestellt: rule6, 7, 12, 16, 25 abschalten und Prio je Projekttyp
