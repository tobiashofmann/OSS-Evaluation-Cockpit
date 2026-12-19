# Schnellstart

Nötig sind [Node.js](https://nodejs.org/) 24 und eine Kopie des Repositorys.

## Mit Demodaten ausprobieren

```sh
npm ci
npm run sample-data
npm run dev
```

Die App läuft unter <http://localhost:5173>. Ein Token ist dafür nicht nötig. `sample-data` überschreibt nie echte Ergebnisse.

## Echte Projekte bewerten

1. Ein GitHub-Token anlegen und in der Datei `.env` als `token=…` speichern. Welche Rechte es braucht, steht in der [Token-Anleitung](/docs/GITHUB-TOKEN) (englisch). Unter macOS legt `npm run token -- set github` es stattdessen im Schlüsselbund ab.
2. App bauen und lokalen Server starten, mit einem Befehl:

   ```sh
   npm start
   ```

3. <http://127.0.0.1:5174> öffnen, ein Projekt über seine URL hinzufügen oder eine `package.json` importieren und einen Test starten.

Alle Projekte ohne die App bewerten: `npm run evaluate`.

## Ergebnisse veröffentlichen

Das Repository enthält die GitHub-Workflows. Sie brauchen zwei Einstellungen:

1. Unter **Settings → Pages** als Quelle **GitHub Actions** wählen.
2. Das Repository-Secret `EVAL_GITHUB_TOKEN` anlegen, für Projekte auf GitLab auch `EVAL_GITLAB_TOKEN`.

Danach veröffentlicht jeder Push auf `main` diese Website mit der App. Ein wöchentlicher Lauf bewertet alle Projekte und veröffentlicht die neuen Ergebnisse.
