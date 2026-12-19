# Lokalen Server mit npm start bauen und starten

<!-- canvas-meta: branch=feat/npm-start; lang=de; phase=final; created=2026-11-28; updated=2026-12-18 -->

![Action Canvas](feat-npm-start.png)

## Maßnahme
- Lokaler Server mit npm start

## Beschreibung
- npm start baut die App und startet den lokalen Server
- Optionen nach -- gehen an den Server, z. B. --port 8080
- Ziel: ein Befehl statt zwei für die lokale Nutzung

## Hintergrund
- Bisher waren zwei Befehle nötig: npm run build und npm run serve
- npm start ist der übliche Befehl, den man zuerst ausprobiert

## Mehrwert
- Ein Befehl für den Start, immer mit aktueller Oberfläche
- Weniger Fehler durch einen veralteten oder fehlenden Build

## Stakeholder
- Beteiligt: Projektverantwortlicher (Entwickler)
- Betroffen: alle, die das Cockpit lokal nutzen

## IT
- npm-Skript in package.json, Express-Server src/server/main.ts

## Kritische Erfolgsfaktoren
- Der Build dauert nur wenige Sekunden
- Bestehende Befehle (serve, dev:server) bleiben unverändert

## Ressourcen
- Personal: unter einer Stunde
- Kosten: keine neuen Kosten oder Abhängigkeiten

## Umsetzung
- Zeitlicher Horizont: 1/5 – In unter einer Stunde erledigt
- Komplexität: 1/5 – Ein neues npm-Skript
- Kosten: 1/5 – Keine neuen Kosten oder Abhängigkeiten
- Risiko: 1/5 – Bestehende Befehle bleiben gleich

## Erforderliche Aktivitäten zur Umsetzung
- [x] Skript, Doku, manueller Test — KI — nächster Schritt
- [x] Review und Merge — Projektverantwortlicher — vor dem Merge

## Offene Punkte
