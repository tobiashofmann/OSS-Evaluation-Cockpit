---
layout: home

hero:
  name: OSS Evaluation Cockpit
  text: Wissen, worauf man baut
  tagline: Prüft Projekte auf GitHub und GitLab nach eigenen Regeln und zeigt auf einen Blick, wo Handlungsbedarf besteht.
  actions:
    - theme: brand
      text: App öffnen
      link: /app/
      target: _self
    - theme: alt
      text: Schnellstart
      link: /de/quickstart
    - theme: alt
      text: Qualitätsberichte
      link: /de/quality-reports

features:
  - title: 49 eingebaute Regeln
    details: Lizenz, Sicherheitsrichtlinie, aktive Maintainer, Releases, CI, bekannte Schwachstellen und mehr. Priorität und Schwellwerte jeder Regel sind änderbar.
  - title: Ein Status je Projekt
    details: Die schwerste nicht bestandene Prüfung entscheidet über Rot, Gelb, Blau oder Grün. Tags zeigen den Status aller Projekte eines Produkts oder einer Abteilung.
  - title: Eigene Maßstäbe
    details: Varianten ändern Regeln und Toleranzen für ausgewählte Projekte. Eigene Regeln kommen als JavaScript-Module dazu.
  - title: Keine Datenbank
    details: Konfiguration und Ergebnisse sind Dateien in Git. Ein wöchentlicher GitHub-Workflow führt die Regeln aus und veröffentlicht die Ergebnisse.
---

## So funktioniert es

1. Die Projekte stehen in `config/repos.json`. Mit dem lokalen Server lassen sich auch die Abhängigkeiten einer `package.json` importieren.
2. `npm run evaluate` führt die Regeln aus, auf dem eigenen Rechner oder jede Woche in GitHub Actions.
3. Die App zeigt die Ergebnisse, den Verlauf jedes Projekts und den Grund für seinen Status.

Die veröffentlichte App ist schreibgeschützt. Projekte anlegen, Tests starten und Varianten bearbeiten geht mit dem [lokalen Server](/de/quickstart).

Wie das Cockpit selbst getestet wird und woraus es besteht, zeigen die [Qualitätsberichte](/de/quality-reports).
