# Regeltyp „Bedingt“ in „Ohne Wertung“ umbenennen

<!-- canvas-meta: branch=feat/unrated-rule-type; lang=de; phase=final; created=2026-12-18; updated=2026-12-18 -->

![Action Canvas](feat-unrated-rule-type.png)

## Maßnahme
- Regeltyp „Ohne Wertung“

## Beschreibung
- Regeln mit Prio 0 heißen „Ohne Wertung“ (en: Not Scored, pt-BR: Não pontuada)
- Der Projektstatus „Bedingt“ behält seinen Namen
- Ziel: jeder Begriff hat in der App nur eine Bedeutung

## Hintergrund
- „Bedingt“ war zugleich Regeltyp und oranger Projektstatus

## Mehrwert
- Der Name sagt direkt, dass die Regel den Status nicht ändert

## Stakeholder
- Beteiligt: Projektverantwortlicher (Entwickler)
- Betroffen: alle, die Ergebnisse und Testsuite lesen

## IT
- Vue-Oberfläche: Texte in src/ui/i18n (en, de, pt-BR)

## Kritische Erfolgsfaktoren
- Kein Regeltyp heißt wie ein Projektstatus (per Test abgesichert)

## Ressourcen
- Personal: unter einer Stunde (KI)
- Kosten: keine

## Umsetzung
- Zeitlicher Horizont: 1/5 – unter einer Stunde
- Komplexität: 1/5 – nur Texte
- Kosten: 1/5 – keine
- Risiko: 1/5 – Verhalten und Daten bleiben gleich

## Erforderliche Aktivitäten zur Umsetzung
- [x] Texte, Test und Doku anpassen — KI — nächster Schritt
- [x] Merge nach main — Projektverantwortlicher — vor dem Merge
