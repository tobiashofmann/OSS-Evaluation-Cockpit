# Projekttypen: Regeln gelten je nach Verwendung eines Projekts

<!-- canvas-meta: branch=feat/project-types; lang=de; phase=final; created=2026-11-26; updated=2026-11-26 -->

![Action Canvas](feat-project-types.png)

## Maßnahme
- Projekttypen für Regeln

## Beschreibung
- Jedes Projekt erhält einen Pflichttyp: development oder guidance
- Regeln geben an, für welche Typen sie gelten (ohne Angabe: alle)
- Anzeige und Filter in der Weboberfläche
- Ziel: nur passende Regeln prüfen, Prioritäten bleiben unverändert

## Hintergrund
- Projekte werden unterschiedlich genutzt: im Coding oder als Governance
- Manche Regeln sind für Governance-Projekte unwichtig, z. B. die Lizenz

## Mehrwert
- Governance-Projekte werden nicht an Code-Regeln gemessen
- Ergebnisse spiegeln die Verwendung eines Projekts wider
- Projekte lassen sich nach Typ filtern

## Stakeholder
- Beteiligt: Projektverantwortlicher (Entwickler)
- Betroffen: Nutzer des Cockpits und der Auswertung

## IT
- Regel-Engine und CLI (src/core, src/cli)
- Konfiguration und Schemas (config/)
- Vue-Weboberfläche und lokaler Server (src/ui, src/server)

## Kritische Erfolgsfaktoren
- Alle Projekte sind richtig eingeordnet
- Prioritäten bleiben unverändert
- Texte in Englisch, Deutsch und brasilianischem Portugiesisch

## Ressourcen
- Personal: wenige Stunden
- Kosten: keine neuen Kosten oder Abhängigkeiten

## Umsetzung
- Zeitlicher Horizont: 1/5 – Innerhalb weniger Stunden umgesetzt
- Komplexität: 3/5 – Betrifft Konfiguration, Engine, Server und Oberfläche
- Kosten: 1/5 – Keine neuen Kosten oder Abhängigkeiten
- Risiko: 2/5 – repos.json ohne Typ wird ab jetzt abgelehnt

## Erforderliche Aktivitäten zur Umsetzung
- [x] Typen in Konfiguration, Engine, Server — KI — vor dem Merge
- [x] Oberfläche, Texte, Tests, Doku — KI — vor dem Merge
- [x] Einordnung der Projekte prüfen — Projektverantwortlicher — vor dem Merge
- [x] Prüfen und mergen — Projektverantwortlicher — vor dem Merge
- [ ] Neu auswerten, damit Typen erscheinen — Projektverantwortlicher — nach dem Merge

## Offene Punkte
