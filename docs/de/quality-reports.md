<script setup>
import { withBase } from 'vitepress';
</script>

# Qualitätsberichte

Diese Berichte zeigen die Qualität des Cockpits selbst, nicht die der bewerteten Projekte. Sie entstehen bei jedem Deployment neu und sind auf Englisch.

| Bericht | Inhalt |
| --- | --- |
| <a :href="withBase('/reports/allure/')" target="_self">Testergebnisse (Allure)</a> | Jeder Unit-Test und jeder visuelle Test mit Ergebnis und Dauer, die Screenshots der Seiten, dazu der Trend über die letzten 20 Deployments |
| <a :href="withBase('/reports/coverage/')" target="_self">Testabdeckung</a> | Zeilen, Zweige und Funktionen, die die Unit-Tests ausführen |
| <a :href="withBase('/reports/sbom/production.html')" target="_self">SBOM: Produktion</a> | Pakete und Lizenzen, die App, Kommandozeile und lokaler Server brauchen |
| <a :href="withBase('/reports/sbom/development.html')" target="_self">SBOM: Entwicklung</a> | Dasselbe mit allen Werkzeugen für Build, Tests und Dokumentation |

## Gut zu wissen

- **Tests:** Die Website wird nur veröffentlicht, wenn alle Tests bestehen. Von jeder Seite wird automatisch ein Screenshot verglichen, die Details werden von Hand geprüft, siehe [Testübersicht](/docs/test-table) (englisch).
- **Trend:** Im Allure-Bericht oben links das Menü öffnen und **Graphs** wählen.
- **Testabdeckung:** Sie umfasst Logik, Server und Kommandozeile, nicht die Vue-Komponenten. Mindestens 70 % sind Pflicht.
- **SBOM:** Ein rotes Banner nennt Lizenzen ohne OSI-Freigabe und Lizenzen mit starkem Copyleft (GPL, AGPL). Creative Commons (CC0, CC-BY) und PSF-2.0 sind akzeptiert.

## SBOM-Dateien

| Umfang | CycloneDX | SPDX |
| --- | --- | --- |
| Produktion | <a :href="withBase('/reports/sbom/sbom-production.cdx.json')" target="_self">sbom-production.cdx.json</a> | <a :href="withBase('/reports/sbom/sbom-production.spdx.json')" target="_self">sbom-production.spdx.json</a> |
| Entwicklung | <a :href="withBase('/reports/sbom/sbom-development.cdx.json')" target="_self">sbom-development.cdx.json</a> | <a :href="withBase('/reports/sbom/sbom-development.spdx.json')" target="_self">sbom-development.spdx.json</a> |

## Selbst erzeugen

`npm run reports` schreibt die Berichte nach `reports/site/`. `npm run site` baut die ganze Website in `_site/`. Mit `npm run docs:dev` gibt es die Berichte nicht.
