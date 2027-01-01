# Regelkatalog

Spezifikation aller Regeln als Konzept: was jede Regel prüft, wie und womit, jeweils für **GitHub (GH) und GitLab (GL)**.
Das Dokument dient als Eingabe, um die Regeln zu implementieren, und beschreibt ausschließlich das Soll. Eine bestehende Implementierung ist nicht Teil der Spezifikation.

Aufbau: Vorbedingungen · 1 Konventionen · 2 Regeltabelle · 3 JSON-Schema für `config.json` · 4 JSON-Schema für `repos.json` · 5 Regeln mit Prio 0 (Voraussetzungen).

## Vorbedingungen

- **Zielplattformen:** das Tool prüft Projekte auf **GitHub** (github.com, GitHub Enterprise Server) **und GitLab** (gitlab.com, self-managed). Jede Regel muss auf beiden Plattformen funktionieren. Wo das nicht oder nur eingeschränkt geht, steht es in der Spalte „Plattform" der Regeltabelle.
- **Plattform pro Repo:** `repos.json` → `platform` (`github` oder `gitlab`, Standard `github`) und optional `baseUrl` (Web-URL der Instanz, Standard `https://github.com` bzw. `https://gitlab.com`; für Enterprise- oder self-managed-Instanzen setzen).
- **Projektbezeichnung:** GH: `owner` + `repo`. GL: `owner` ist der Namespace und darf Untergruppen enthalten (`group/subgroup`), `repo` ist der Projekt-Slug. Als GL-Projekt-ID dient der URL-kodierte Pfad (`group%2Fsubgroup%2Fproject`) oder die numerische ID.
- **Tokens sind an ihren Host gebunden:** `baseUrl` muss mit `https://` beginnen. `process.env.token` wird nur an github.com gesendet, `process.env.gitlab_token` nur an gitlab.com. Jeder andere Host braucht eine eigene Variable `token__<host>` (GitHub) bzw. `gitlab_token__<host>` (GitLab); darin steht `_` für einen Punkt, `__` für einen Bindestrich, ein Port folgt nach `___`. Es gibt keinen Rückfall auf ein anderes Token: fehlt die Variable, bricht der Lauf vor dem ersten Aufruf ab. Anfragen gehen nur an den Ursprung der API, auch bei Weiterleitungen und Folgeseiten.
- **Tokens:** GH: `process.env.token`. GL: `process.env.gitlab_token`, ein Personal oder Project Access Token mit Scope `read_api`. Details einzelner GL-Endpunkte (Protected Branches) können eine höhere Rolle erfordern. Für rule20 bis rule23 braucht der GH-Token zusätzlich Lesezugriff auf Actions, Dependabot- und Code-Scanning-Alerts, Administration und Projects.
- **Plattform-Abstraktion (Empfehlung):** Regeln greifen nicht direkt auf Octokit zu, sondern über ein Provider-Interface (`GitHubProvider`, `GitLabProvider`), das normalisierte Werte liefert (z. B. `forksCount`, `starCount`, `defaultBranch`, `createdAt`, `archived`, `visibility`, `licenseSpdx`, `hasWiki`, `hasIssues`, Branch-, Issue-, Release- und Datei-Abfragen). Die Regeln bleiben plattformneutral, nur die Provider kennen die jeweilige API. Kann ein Provider eine Regel nicht unterstützen (Spalte „nur GH"), wird sie für dieses Repo übersprungen.

## 1. Gemeinsame Konventionen

- **Ergebnis:** jede Regel liefert `{ title, description, prio, result }`. `result` ist ein Boolean (`true` = Anforderung erfüllt). `title`, `description` und `prio` kommen aus `config.rules.ruleN`. Konnte eine Regel nicht ermittelt werden (siehe Fehlerbehandlung), kommt zusätzlich das Feld `error` (String) dazu und `result` ist `false`.
- **Projekt-Schlüssel:** `owner/repo` kann auf GH und GL gleichzeitig existieren. Der Schlüssel `project` in den Ergebnissen enthält deshalb den Host (`github.com/owner/repo`), und jedes Projekt bekommt ein Feld `platform`.
- **Prio:** 1 = kritisch (Fehlschlag → rot), 2 = Warnung (gelb), 3 = Information (blau). 0 = bedingte Regel: sie lässt sich nur mit Eigentümer- bzw. Admin-Rechten oder einer bestimmten Plattformstufe (z. B. GitLab Ultimate) prüfen und läuft nur, wenn diese Voraussetzung erfüllt ist (Abschnitt 5). Auch eine Regel ohne Voraussetzung kann auf Prio 0 stehen, um nur zur Information ausgewiesen zu werden. Prio 0 hat keine Ampelfarbe und fließt nicht in den Gesamtstatus ein.
- **Schwellwerte:** stehen ausschließlich in `config.rules.ruleN.config`. Nichts hartcodieren, und keine Werte einer anderen Regel verwenden. Schwellwerte gelten für beide Plattformen gleich.
- **Technik:** GH über die REST API (Octokit, Throttling über `@octokit/plugin-throttling`). GL über die REST API v4 (`/api/v4`, z. B. per `fetch` oder `@gitbeaker/rest`, mit eigenem Retry bei HTTP 429 anhand `Retry-After`). Es wird nichts geklont und kein anderer Hoster abgefragt. Ausnahmen: Regel 17 nutzt per `fetch` die npm-Download- und die npm-Registry-API (ohne Auth), Regel 19 ruft die Webseite des Projekts per HTTP ab, Regel 23, 29 und 32 nutzen auf GH die GraphQL API (`octokit.graphql`), Regel 27 und 28 die OSV-API (`api.osv.dev`), Regel 30 die OpenSSF-Scorecard-API (`api.securityscorecards.dev`), Regel 33 die npm Registry, Regel 6 auf GH optional `git ls-remote`.
- **An/Aus:** eine Regel läuft nur, wenn `config.rules.ruleN.enabled === true`, die Plattform des Repos in `config.rules.ruleN.platforms` steht, die Regel diese Plattform unterstützt (Abschnitt 2), der Projekttyp des Repos (`repos.json` → `type`) in `config.rules.ruleN.projectTypes` steht oder dort nichts angegeben ist, ihre Voraussetzung erfüllt ist, sofern sie eine hat (Abschnitt 5), UND sie nicht in `repos.json` → `disabledRules` des Repos steht. Alles andere wird nicht ausgeführt, erscheint nicht in den Ergebnissen und fließt nicht in den Gesamtstatus ein. Eine Regel ohne Eintrag in `config.rules` wird mit Warnung übersprungen.

### Zusätzliche Validierungen für alle Regeln

- **Config beim Start prüfen:** `config.json` gegen das Schema aus Abschnitt 3 und `repos.json` gegen Abschnitt 4 validieren (z. B. mit Ajv). Bei einem Fehler abbrechen, bevor der erste API-Aufruf läuft.
- **Token pro Plattform:** fehlt das Token einer Plattform, die in `repos.json` vorkommt, wird dafür abgebrochen. GH ohne Token hat nur 60 Requests pro Stunde, und rule22 braucht dort einen Token mit Admin-Rechten auf das Repo (rule14 nur für die Härtung).
- **Repo vorab prüfen:** ein Abruf des Projektobjekts pro Repo (GH: `GET /repos/{owner}/{repo}`, GL: `GET /projects/:id`). 404 ⇒ Projekt nicht vorhanden oder kein Zugriff: alle Regeln des Repos überspringen und einmal loggen (statt einer Fehlermeldung pro Regel). GH 301 ⇒ Repo umbenannt oder umgezogen: Warnung loggen. Die Antwort cachen und an alle Regeln weitergeben, die das Projektobjekt brauchen (rule5–10, 14–16, 19, 38).
- **HTTP-Fehler unterscheiden:** 404 ⇒ Anforderung nicht erfüllt, `result: false`. 401, 403, 429 und 5xx ⇒ „nicht ermittelbar": `result: false` mit `error`, aber nie als normaler Fehlschlag werten und nie als Erfolg. Der Fehler einer Regel darf nie die Prüfung der übrigen Regeln oder Repos abbrechen.
- **Zeitlimit:** jeder API-Aufruf hat ein Zeitlimit von 30 Sekunden je Versuch, einschließlich des Lesens der Antwort (`--timeout` ändert es). Wartezeiten wegen Rate-Limits zählen nicht, ein abgebrochener Aufruf wird nicht wiederholt. Eine Überschreitung ist „nicht ermittelbar" wie ein 5xx, nie „nicht erfüllt". rule19 nutzt für die Webseite ihr eigenes `timeoutMs`.
- **Typprüfung:** numerische Felder (`forks`, `forks_count`, `stargazers_count`, `star_count`, `subscribers_count`, `health_percentage`, `downloads` …) müssen `typeof === "number"` sein. Sonst `false` mit `error`. Ein Vergleich wie `undefined < n` darf nie ein Ergebnis liefern.
- **Paginierung:** Listen-Endpunkte liefern standardmäßig nur 30 (GH) bzw. 20 (GL) Einträge pro Seite. Zählungen (u. a. Regel 1, 2, 3, 4 und 12) müssen deshalb paginieren: GH `octokit.paginate` oder `per_page=100` mit allen Seiten; GL `per_page=100` und `X-Next-Page` folgen. Der Header `X-Total` von GL eignet sich nicht für Zählungen, weil er bei mehr als 10.000 Treffern fehlt; Issues werden über `GET /projects/:id/issues_statistics` gezählt. Antwortet GL darauf bei sehr großen Projekten nicht rechtzeitig (HTTP 500), ist die Regel nicht ermittelbar.
- **Nicht verwendet:** `config.rules.ruleN.url` und `config.config.customRulesOverride` sind im Schema reserviert und haben keine definierte Wirkung.

## 2. Regeltabelle

Config-Schlüssel in `Code`-Schreibweise stehen unter `config.rules.ruleN.config`. Zahlen in Klammern sind Beispielwerte der Referenzkonfiguration. Schlüssel in der Spalte „Zusätzliche Validierungen" sind neu und optional, ihre Standardwerte stehen im Schema (Abschnitt 3). Steht in einer Zelle (GH) oder (GL), gilt der Punkt nur für diese Plattform.

Spalte „Plattform":

- **GH + GL:** die Anforderung ist auf beiden Plattformen gleich prüfbar.
- **GH + GL (GL eingeschränkt):** die Anforderung gilt auf beiden, aber die GL-Umsetzung weicht ab oder prüft weniger. Details in der Spalte „Womit (GitLab)".
- **nur GH:** auf GL nicht prüfbar. Die Regel wird für GL-Repos übersprungen.

| ID | Name | Prio | Plattform | Was wird geprüft | Wie wird geprüft | Zusätzliche Validierungen | Womit (GitHub) | Womit (GitLab) |
| ---- | ------ | ------ | ----------- | ------------------ | ------------------ | --------------------------- | ---------------- | ---------------- |
| rule1 | Number of branches | 3 | GH + GL | Das Projekt hat mehrere Branches (z. B. PRD und DEV). | Anzahl der Branches ≥ `min` (2). Nur Information: kurzlebige Branches und Trunk-based Development sind gute Praxis. | Branches, deren Name zu `ignoreBranchPatterns` passt (Standard `dependabot/*`, `renovate/*`), nicht mitzählen, sonst erfüllen Bot-Branches die Regel. Alle Seiten laden. | `GET /repos/{owner}/{repo}/branches`, Länge von `data`. | `GET /projects/:id/repository/branches` (`per_page=100`), Länge der Liste. |
| rule2 | Number of protected branches | 2 | GH + GL | Mindestens ein Branch ist geschützt. | Anzahl der Branches mit `protected === true` ≥ `minProtectedBranches` (1). | Alle Seiten laden. Nur Branches zählen, deren Name zu `branchPatterns` passt (Standard `*`), z. B. `main`, `release/*`. | `GET /repos/{owner}/{repo}/branches`, Feld `protected` je Branch. | `GET /projects/:id/repository/branches`, Feld `protected` je Branch. |
| rule3 | Share of open issues | 3 | GH + GL | Kürzlich aktive Issues werden erledigt, statt offen zu bleiben. | Von den Issues, die seit `jetzt − days` (365) geändert wurden, sind höchstens `maxOpenPercentage` (50 %) noch offen ⇒ erfüllt. Keine solchen Issues ⇒ `onNoIssues` (`pass`/`fail`, Standard `pass`). | Ein Anteil statt einer Anzahl, damit große, aktive Projekte nicht wegen ihrer Größe durchfallen. (GH) Pull Requests ausschließen (`excludePullRequests`, Standard true). Issues deaktiviert ⇔ `has_issues` bzw. `issues_enabled === false` im Projektobjekt, nicht auf einen Fehlercode verlassen; dann entscheidet `onIssuesDisabled` (`pass`/`fail`, Standard `pass`). Zwei Zählabfragen statt alle Issues zu laden. | Search API, je Abfrage nur `total_count` (`per_page=1`): `GET /search/issues?q=repo:{owner}/{repo} is:issue updated:>={Datum}` (gesamt) und mit zusätzlichem `is:open` (offen). Ohne `excludePullRequests` entfällt `is:issue`. | `GET /projects/:id/issues_statistics?updated_after={ISO-Datum}`, Felder `statistics.counts.all` (gesamt) und `opened` (offen). Merge Requests sind in dieser Liste nicht enthalten. |
| rule4 | Number of contributors | 2 | GH + GL (GL eingeschränkt) | Das Projekt hat eine Mindestzahl an Contributors (Community-Größe, Bus-Faktor). | Anzahl der Contributors ≥ `min` (5). Nicht kritisch, weil rule29 den Bus-Faktor schon genauer prüft. | Bots ausschließen (`excludeBots`, Standard true). Alle Seiten laden. (GL) Die Bot-Erkennung ist nur heuristisch (Name oder E-Mail enthält `[bot]` bzw. `bot`). | `GET /repos/{owner}/{repo}/contributors`, Länge von `data`. Bots an `type === "Bot"` (z. B. `dependabot[bot]`) erkennen. | `GET /projects/:id/repository/contributors`, Länge der Liste. Zählt Commit-Autoren nach Name und E-Mail, nicht nach Konto: dieselbe Person mit mehreren E-Mail-Adressen zählt mehrfach. |
| rule5 | License | 1 | GH + GL | Das Projekt steht unter einer erlaubten Lizenz (Allowlist, hier MIT, Apache-2.0, ISC, MPL-2.0, EPL-2.0 und OSC-1.0; alle sind von der OSI anerkannt). | Lizenz ist vorhanden und ihre SPDX-ID ∈ `licenses`. Erkennt die Plattform keine Lizenz, entscheidet das Feld `license` der `package.json` im Hauptverzeichnis. Auch dort keine ⇒ nicht erfüllt. | Die `package.json` wird nur ersatzweise gelesen, weil die Plattformen eine Lizenzdatei nicht erkennen, die vom Originaltext abweicht. Der Text der Lizenzdatei wird nicht ausgewertet. GitHub kennt OSC-1.0 nicht, ein solches Projekt besteht dort nur über die Angabe in der `package.json`. Bei einer Auswahl wie `(MIT OR GPL-3.0)` reicht eine erlaubte Lizenz, andere Kombinationen gelten als nicht erlaubt. Vergleich dort case-insensitive. Ein Fehlschlag nennt die gefundene Lizenz. (GH) `license === null` oder `spdx_id` ∈ {`null`, `NOASSERTION`} (Datei vorhanden, aber nicht erkannt, z. B. „Other") ⇒ nicht erkannt. Vergleich exakt und case-sensitive. (GL) `license === null` oder `key === "other"` ⇒ nicht erkannt. Der `key` ist kleingeschrieben (z. B. `mit`, `apache-2.0`), daher case-insensitive gegen `licenses` vergleichen. `licenses` darf nicht leer sein (Schema). | `GET /repos/{owner}/{repo}`, Feld `license.spdx_id` (von GitHub erkannte Lizenzdatei). Ersatzweise `GET /repos/{owner}/{repo}/contents/package.json`. | `GET /projects/:id?license=true`, Feld `license.key`. Der Parameter `license=true` ist nötig, sonst fehlt das Feld. |
| rule6 | Wiki has content | 3 | GH + GL | Hat das Projekt ein aktiviertes Wiki, enthält es Inhalt. | Wiki-Feature entspricht `available` (true). Ist es deaktiviert, obwohl `available` true ist, entscheidet `onDisabled` (Standard `fail`; `pass`: der Inhalt kann auf der Website oder in GitHub Pages liegen). | Optional (`requireContent`, Standard false): das Wiki enthält mindestens eine Seite. In der Standardkonfiguration `requireContent: true` und `onDisabled: "pass"`: kein Wiki ist in Ordnung, ein aktiviertes Wiki ohne Seite nicht. (GH) Die REST API liefert das nicht. GitHub legt das Wiki-Git-Repo mit der ersten Seite an; geprüft wird per Git Smart HTTP ohne Token (`GET {baseUrl}/{owner}/{repo}.wiki.git/info/refs?service=git-upload-pack`, die Anfrage von `git ls-remote`): 200 ⇒ Seiten vorhanden, 401/403/404 ⇒ keine. Bei privaten Repos ist das ohne Token nicht lesbar ⇒ „nicht ermittelbar“. (GL) Per REST prüfbar. | `GET /repos/{owner}/{repo}`, Feld `has_wiki`. Bei `requireContent` zusätzlich Git Smart HTTP (siehe Hinweise), kein API-Kontingent. | `GET /projects/:id`, Feld `wiki_enabled`. Bei `requireContent`: `GET /projects/:id/wikis` nicht leer. |
| rule7 | Forks | 3 | GH + GL | Das Projekt wurde oft genug geforkt (Verbreitung). | Anzahl Forks ≥ `min` (10). | Nur die allgemeine Typprüfung (Abschnitt 1). | `GET /repos/{owner}/{repo}`, Feld `forks`. | `GET /projects/:id`, Feld `forks_count`. |
| rule8 | Stars | 2 | GH + GL | Das Projekt hat genug Stars (Popularität). | Anzahl Stars ≥ `min` (20). | Nur die allgemeine Typprüfung (Abschnitt 1). | `GET /repos/{owner}/{repo}`, Feld `stargazers_count`. | `GET /projects/:id`, Feld `star_count`. |
| rule9 | Watching | 3 | nur GH | Das Projekt hat genug Beobachter. | Anzahl Watcher ≥ `min` (20). | `subscribers_count` muss vorhanden und eine Zahl sein, sonst `false` mit `error`. | `GET /repos/{owner}/{repo}`, Feld `subscribers_count` (nicht `watchers`, das ist bei GitHub identisch mit `stargazers_count`). | Nicht prüfbar: GitLab liefert keine Zahl der Beobachter über die API. Die Regel wird für GL-Repos übersprungen. |
| rule10 | Project is not archived nor disabled | 1 | GH + GL (GL eingeschränkt) | Das Projekt ist aktiv, also weder archiviert noch deaktiviert. | `archived` entspricht dem Config-Wert `archived` (false) UND `disabled` dem Config-Wert `disabled` (false). | Optional (`requirePublic`, Standard false): das Repo ist öffentlich. | `GET /repos/{owner}/{repo}`, Felder `archived`, `disabled`, `private` (öffentlich ⇔ `private === false`). | `GET /projects/:id`, Feld `archived`. `disabled` hat kein Pendant und wird ignoriert. Öffentlich ⇔ `visibility === "public"`. |
| rule11 | Readme available | 2 | GH + GL | Das Projekt hat eine ausreichend umfangreiche README. | README existiert UND Länge ≥ `minLength` (1000). Keine README (404) ⇒ nicht erfüllt. | Länge am dekodierten und getrimmten Text messen, nicht an der Dateigröße, damit Whitespace und Leerzeilen nicht zählen. Ob überhaupt eine README mit Text vorhanden ist, prüft rule40. | `GET /repos/{owner}/{repo}/readme`, Felder `path`, `content` (base64). | Im Wurzelverzeichnis eine Datei `README*` suchen (Name ohne Endung `readme`, case-insensitive): `GET /projects/:id/repository/tree?ref={default_branch}&per_page=100`. Inhalt über `GET /projects/:id/repository/files/{path}/raw?ref={default_branch}`. |
| rule12 | Releases available | 2 | GH + GL (GL eingeschränkt) | Das Projekt veröffentlicht Releases. | Anzahl der Releases ≥ `min` (1). | (GH) Drafts (`draft === true`) nie zählen. Pre-Releases (`prerelease === true`) nur mit `includePrereleases` (Standard false). (GL) Es gibt keine Drafts oder Pre-Releases, `includePrereleases` hat keine Wirkung. Releases mit `upcoming_release === true` (Datum in der Zukunft) nicht zählen. Nur die neuesten 300 Releases laden (3 Seiten), weil einzelne Projekte Tausende haben. Ist die Grenze erreicht und `min` nicht erfüllt ⇒ „nicht ermittelbar". | `GET /repos/{owner}/{repo}/releases`, Länge von `data`. | `GET /projects/:id/releases`, Länge der Liste ohne `upcoming_release`. |
| rule13 | Community health | 2 | GH + GL (GL eingeschränkt) | Das Projekt erfüllt die gängigen Community-Standards (Health-Score und Pflichtdateien). | `health_percentage` ≥ `min_health_percentage` (60). Zusätzlich muss jede Datei vorhanden sein, deren Flag in `config` `true` ist (`code_of_conduct`, `contributing`, `issue_template`, `pull_request_template`, `license`, `readme`). In der Standardkonfiguration sind `contributing`, `license` und `readme` `true`. Flags mit `false` oder ohne Eintrag werden übersprungen. Fehlt eine geforderte Datei ⇒ nicht erfüllt. | Null-sicher prüfen. `health_percentage` muss eine Zahl zwischen 0 und 100 sein. (GH) `code_of_conduct` gilt als vorhanden, wenn `files.code_of_conduct` oder `files.code_of_conduct_file` nicht `null` ist. (GL) `health_percentage` wird selbst berechnet und ist nicht mit dem GitHub-Wert vergleichbar (siehe Spalte GitLab). | `GET /repos/{owner}/{repo}/community/profile`, Felder `health_percentage`, `files.*` (`null` = fehlt). | Es gibt keinen Community-Profil-Endpunkt. Die Punkte einzeln prüfen: Projekt-`description` nicht leer, README, LICENSE, CONTRIBUTING, CODE_OF_CONDUCT (Wurzel, `docs`, `.gitlab`), `issue_template` ⇔ Dateien in `.gitlab/issue_templates/`, `pull_request_template` ⇔ Dateien in `.gitlab/merge_request_templates/`, jeweils über `GET /projects/:id/repository/tree?path=...`. `health_percentage` = erfüllte Punkte / 7 × 100, gleich gewichtet. GitHub gewichtet anders, der Schwellwert ist daher nicht 1:1 übertragbar. |
| rule14 | Main branch is protected | 1 | GH + GL (GL eingeschränkt) | Der Default-Branch ist durch Branch Protection geschützt. | Default-Branch ermitteln. Er gilt als geschützt, wenn die Abfrage Schutz meldet; fehlender Schutz ⇒ nicht erfüllt. Ohne weitere Config gibt es keinen Schwellwert. | (GH) (a) 404 mit Meldung „Branch not protected" ⇒ `false`. 403 (Token ohne Admin-Recht) ⇒ „nicht ermittelbar" mit `error`, nicht als ungeschützt werten. (b) Schutz kann auch über Repository Rulesets bestehen, dann liefert der klassische Endpunkt 404. Bei 404 zusätzlich `GET /repos/{owner}/{repo}/rules/branches/{branch}` prüfen (`acceptRulesets`, Standard true): nicht leer ⇒ geschützt. (c) Optionale Härtung nur für klassische Protection: `minRequiredApprovals` (Standard 0) gegen `required_pull_request_reviews.required_approving_review_count`, `disallowForcePushes` gegen `allow_force_pushes.enabled`, `disallowDeletions` gegen `allow_deletions.enabled` (je Standard false). (GL) nur `disallowForcePushes` wird unterstützt. | `GET /repos/{owner}/{repo}` (Feld `default_branch`), dann `GET /repos/{owner}/{repo}/branches/{branch}/protection`, ggf. `GET /repos/{owner}/{repo}/rules/branches/{branch}`. Die Kernprüfung geht ohne Admin-Recht über das Feld `protected` von `GET /repos/{owner}/{repo}/branches/{branch}`. Der Protection-Endpunkt (Token mit Admin-Rechten) wird nur für die Härtung (c) gebraucht. | `GET /projects/:id` (Feld `default_branch`), dann `GET /projects/:id/repository/branches/{default_branch}`, Feld `protected`. Für `disallowForcePushes`: `GET /projects/:id/protected_branches/{name}`, Feld `allow_force_push === false` (kann eine höhere Rolle erfordern). `acceptRulesets` und `minRequiredApprovals` haben kein Pendant und werden ignoriert. `disallowDeletions` ist implizit erfüllt, weil sich geschützte Branches nicht löschen lassen. |
| rule15 | Project age | 1 | GH + GL | Das Projekt ist ausgereift und mindestens X Tage alt. | `created_at` ≤ `jetzt − min_days_old` (180 Tage) ⇒ erfüllt. | `created_at` muss ein gültiges Datum sein; Vergleich in UTC. Ist das Repo selbst ein Fork, ist `created_at` das Fork-Datum und nicht aussagekräftig ⇒ Warnung loggen. | `GET /repos/{owner}/{repo}`, Feld `created_at`. Fork ⇔ `fork === true`. | `GET /projects/:id`, Feld `created_at`. Fork ⇔ `forked_from_project` gesetzt. |
| rule16 | Last update | 3 | GH + GL | Das Projekt wird gepflegt: die letzte Aktivität liegt höchstens X Tage zurück. | Datum gemäß `dateField` ≥ `jetzt − last_updated_days` (365 Tage) ⇒ erfüllt. Erkennt aufgegebene Projekte; die aktuelle Aktivität prüft rule38. | `dateField` wählbar: `lastCodeActivity` (Standard, letzte Code-Änderung) oder `lastProjectActivity` (jede Aktivität, auch Stars, Issues und Metadaten). Datum muss gültig sein; ein Datum in der Zukunft (Zeitversatz) zählt als aktuell. | `lastCodeActivity` ⇔ `GET /repos/{owner}/{repo}`, Feld `pushed_at`. `lastProjectActivity` ⇔ Feld `updated_at`. | `lastCodeActivity` ⇔ `GET /projects/:id/repository/commits?ref_name={default_branch}&per_page=1`, Feld `committed_date`. `lastProjectActivity` ⇔ `GET /projects/:id`, Feld `last_activity_at`. |
| rule17 | NPM downloads | 2 | GH + GL | Das Projekt als npm-Paket wird ausreichend genutzt. | Downloads im Zeitraum ≥ `downloads` (1000). Zeitraum: erstes aktives Flag aus `last-year`, `last-month`, `last-week` (Priorität in dieser Reihenfolge). Paketname aus `repos.json` → `npmPackage` (auch Scoped, z. B. `@scope/name`). | (a) `resp.ok` prüfen: 404 ⇒ Paket unbekannt ⇒ `false`; 429 und 5xx ⇒ „nicht ermittelbar". (b) `downloads` muss eine Zahl sein. (c) Fehlt `npmPackage` für das Repo: `onMissingPackage` entscheidet (`fail` ⇒ `false`, `skip` ⇒ Regel für dieses Repo überspringen; ohne Angabe `fail`, in der Standardkonfiguration `skip`). (d) `verifyRepositoryLink` (Standard true): `repository.url` des Pakets in der Registry verweist auf das geprüfte Projekt (Host und Pfad), sonst `false` (verhindert ein fremdes Paket gleichen Namens). | npm Downloads API (kein GitHub): `GET https://api.npmjs.org/downloads/point/{period}/{package}`. Für (d) npm Registry: `GET https://registry.npmjs.org/{package}`. Beide per `fetch`, keine Auth. `repository.url` gegen `github.com/{owner}/{repo}` vergleichen. | Identisch, die npm-APIs sind plattformunabhängig. Für (d) `repository.url` gegen `{host}/{owner}/{repo}` des GL-Projekts vergleichen (z. B. `gitlab.com/group/project`). |
| rule18 | Check for security | 1 | GH + GL | Das Projekt hat eine Sicherheitsrichtlinie. | Datei `filename` (`SECURITY.md`) existiert in einem der `searchPaths`. Exakter, case-sensitiver Name. (GH) Mit `includeOrgDefaults` (Standard true) zählt auch die Vorgabe des Owners: dieselbe Datei im Repo `{owner}/.github` (Wurzel, `.github/`, `docs/`), die GitHub für jedes Repo ohne eigene Datei anzeigt. Nicht gefunden ⇒ nicht erfüllt. | Nur 404 ⇒ `false`, andere Fehler weiterreichen statt sie in einem leeren `catch` zu verschlucken. Der Fund muss eine Datei sein (kein Verzeichnis). `searchPaths` (Standard `""`, `.github`, `.gitlab`, `docs`), `requireNonEmpty` (Standard true, gilt auch für die Owner-Vorgabe): Größe > 0. Das Community-Profil meldet `SECURITY.md` nicht, deshalb wird das `.github`-Repo direkt gelesen. (GL) Keine Owner-Vorgaben. | `GET /repos/{owner}/{repo}/contents/{path}`, `type === "file"`, Vergleich von `data.name` mit dem Dateinamen; Owner-Vorgabe `GET /repos/{owner}/.github/contents/{path}`. | `GET /projects/:id/repository/files/{file_path}?ref={default_branch}`. `file_path` URL-kodiert (z. B. `.gitlab%2FSECURITY.md`), `ref` ist Pflicht. 200 ⇒ vorhanden, Felder `file_name`, `size`. |
| rule19 | Website available | 3 | GH + GL (GL eingeschränkt) | Das Projekt gibt eine Webseite an (Homepage oder Pages), und diese ist erreichbar. | URLs aus den `sources` (Standard `homepage`, `pages`) sammeln. Keine URL ⇒ `requireWebsite` entscheidet (true ⇒ nicht erfüllt, false ⇒ erfüllt). Mit URL: HTTP-Abruf, Endstatus 2xx nach höchstens `maxRedirects` (5) Weiterleitungen innerhalb `timeoutMs` (10000) ⇒ erfüllt. Alle gefundenen URLs müssen erreichbar sein, auch wenn `requireWebsite` false ist. Nur Information: viele Projekte dokumentieren in der README oder auf npm, und rule47 prüft die Dokumentation. | Nur `http` und `https`; fehlt das Schema (z. B. `example.com`), `https://` ergänzen. SSRF-Schutz: die URL stammt aus Repo-Metadaten und ist nicht vertrauenswürdig. Hostnamen vor dem Abruf auflösen und Ziele in Loopback-, privaten und Link-Local-Bereichen (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1`, `fc00::/7`) ablehnen, auch nach jeder Weiterleitung. `HEAD`, bei 405 oder 501 Fallback auf `GET` ohne den Body zu lesen. TLS-Zertifikat muss gültig sein. 3xx ohne `Location`, 4xx, 5xx, Timeout, DNS- oder TLS-Fehler ⇒ `false`; einen Netzwerkfehler einmal wiederholen. (GH) Bei Pages darf `status` nicht `errored` sein (bei per Actions veröffentlichten Seiten ist `status` oft `null`); ob die Seite erreichbar ist, entscheidet der HTTP-Abruf. | `GET /repos/{owner}/{repo}`, Feld `homepage` (leer oder `null` ⇒ keine). Pages: `GET /repos/{owner}/{repo}/pages`, Felder `html_url`, `status` (404 ⇒ keine Pages). Danach HTTP-Abruf der URL (`fetch`). | Das Projektobjekt hat kein Homepage-Feld, `sources: ["homepage"]` hat auf GL keine Wirkung. Pages: `GET /projects/:id/pages`, Feld `url` (neuere GL-Versionen, kann die Rolle Maintainer erfordern, vor dem Einsatz verifizieren). Danach HTTP-Abruf der URL. |
| rule20 | CI workflow | 2 | GH + GL | Das Projekt hat eine CI-Pipeline, und diese läuft erfolgreich. | CI ist vorhanden, wenn mindestens ein aktiver Workflow (GH) bzw. eine CI-Konfiguration (GL) existiert; sonst nicht erfüllt. Dann die letzten `runsToCheck` (6) abgeschlossenen Läufe auf dem Default-Branch bewerten: Anteil erfolgreicher Läufe ≥ `minSuccessRate` (60 %) ⇒ erfüllt. Läufe älter als `maxRunAgeDays` (90) zählen nicht. Keine Läufe ⇒ nicht erfüllt. | Abgebrochene (`cancelled`/`canceled`) und übersprungene (`skipped`) Läufe ignorieren. Noch laufende (`queued`, `in_progress`, `pending`, `running`) nicht werten. Läufe von Pull/Merge Requests ausschließen, die gehören zu rule21. `failure`, `timed_out` und `action_required` (GH) bzw. `failed` (GL) zählen als fehlgeschlagen. (GH) Nur Workflows mit `state === "active"`. (GL) CI-Konfiguration ⇔ Datei `.gitlab-ci.yml` oder der Pfad aus `ci_config_path` im Projektobjekt. | `GET /repos/{owner}/{repo}/actions/workflows` (`total_count`, `state`). Läufe: `GET /repos/{owner}/{repo}/actions/runs?branch={default_branch}&status=completed&per_page=100`, Felder `conclusion`, `event` (`pull_request` ausschließen), `created_at`. | Konfiguration: `GET /projects/:id/repository/files/{ci_config_path}?ref={default_branch}`. Läufe: `GET /projects/:id/pipelines?ref={default_branch}&order_by=id&sort=desc&per_page=100`, Felder `status`, `source` (`merge_request_event` ausschließen), `created_at`. |
| rule21 | PR/MR checked by CI | 2 | GH + GL | Pull Requests (GH) bzw. Merge Requests (GL) werden automatisch geprüft, und die Checks laufen erfolgreich durch. | Die letzten `prsToCheck` (5) gemergten PRs/MRs laden, die in den letzten `days` (180) gemergt wurden. Ein PR/MR gilt als bestanden, wenn mindestens ein automatischer Check existiert und alle erfolgreich sind. Anteil bestandener ≥ `minPassedPercentage` (60 %, also 3 von 5, damit ein einzelner instabiler Check nicht entscheidet) ⇒ erfüllt. Gibt es im Zeitraum keine PRs/MRs, entscheidet `onNoPullRequests` (`pass`/`fail`, Standard `fail`). | Drafts und ohne Merge geschlossene PRs/MRs ausschließen; nach `merged_at` filtern, nicht nach dem Sortierfeld. (GH) Bewertet wird der letzte Commit des PR (`head.sha`), nicht ein Check nach dem Merge. Check-Runs und Commit-Status (extern, z. B. andere CI-Dienste) zusammen betrachten: `conclusion` ∈ {`success`, `neutral`, `skipped`} bzw. Status `success` gilt als bestanden. (GL) Die neueste Pipeline des MR muss `status === "success"` haben; `skipped` gilt als nicht geprüft. API-Aufrufe sind pro PR/MR nötig, daher ist `prsToCheck` auf 30 begrenzt. | `GET /repos/{owner}/{repo}/pulls?state=closed&sort=updated&direction=desc&per_page=100`, filtern auf `merged_at != null` und `draft === false`. Je PR: `GET /repos/{owner}/{repo}/commits/{head.sha}/check-runs` und `GET /repos/{owner}/{repo}/commits/{head.sha}/status`. | `GET /projects/:id/merge_requests?state=merged&order_by=updated_at&sort=desc&updated_after={ISO-Datum}`. Je MR: `GET /projects/:id/merge_requests/:iid/pipelines`, Feld `status` der neuesten Pipeline. |
| rule22 | Security alerts active | 0 | GH + GL (GL eingeschränkt) | Die Schwachstellen- und Secret-Überwachung des Repos ist aktiviert (z. B. Dependabot-Alerts). Die Einstellungen sind nur mit Admin-Recht bzw. Ultimate lesbar, deshalb Prio 0. | Jeder Eintrag in `checks` (Standard `dependencyAlerts`, `secretScanning`) wird einzeln geprüft. `mode` `any` (mindestens ein Check aktiv, Standard) oder `all` (alle aktiv) ⇒ erfüllt. | Ein 403 bei einem Check macht ihn „nicht ermittelbar": bei `any` zählen die übrigen Checks, bei `all` ist das Ergebnis `false` mit `error`. Die Check-Namen sind plattformneutral (siehe Spalten GitHub und GitLab). Die öffentlich prüfbaren Checks (`dependencyUpdates`, `codeScanning`) liegen in rule39. | `dependencyAlerts` ⇔ `GET /repos/{owner}/{repo}/vulnerability-alerts` (204 ⇒ aktiv, 404 ⇒ aus oder fehlende Rechte). `secretScanning` ⇔ `security_and_analysis.secret_scanning.status === "enabled"` im Repo-Objekt (nur mit Admin-Token sichtbar). | Dependabot gibt es auf GL nicht. `dependencyAlerts` ⇔ `.gitlab-ci.yml` bindet `Security/Dependency-Scanning.gitlab-ci.yml` oder `Jobs/Dependency-Scanning.gitlab-ci.yml` ein (meist eine Ultimate-Funktion). `secretScanning` ⇔ Template `Security/Secret-Detection.gitlab-ci.yml` oder `Jobs/Secret-Detection.gitlab-ci.yml`. Prüfung per Textsuche in der Datei; Includes aus anderen Dateien werden so nicht aufgelöst (optional `GET /projects/:id/ci/lint?include_merged_yaml=true`, vor dem Einsatz verifizieren). |
| rule23 | Project board assigned | 0 | GH + GL (GL eingeschränkt) | Dem Projekt ist ein Projekt-Board zugeordnet (GH: GitHub Project, GL: Issue Board). | Anzahl der zugeordneten Boards ≥ `min` (1). Geschlossene Projects zählen nicht (`includeClosed`, Standard false). | (GH) Das Feld `has_projects` im Repo-Objekt zeigt nur, dass das Feature aktiviert ist, nicht dass ein Board existiert. Die klassischen Projects (REST) sind abgeschaltet, es zählen nur Projects v2. Der Token braucht ggf. den Scope `read:project`. Die Liste kann `null`-Einträge enthalten (vermutlich Boards, die der Token nicht sehen darf); sie zählen nicht. Fehlt die Liste ganz, ist die Regel „nicht ermittelbar“. (GL) `includeClosed` hat keine Wirkung. Ein Standard-Board legt GitLab üblicherweise erst beim ersten Öffnen an, die Liste kann daher leer sein, obwohl das Feature verfügbar ist. | GraphQL (`octokit.graphql`): `repository(owner, name) { projectsV2(first: 20) { totalCount nodes { closed public } } }`. | `GET /projects/:id/boards`, Länge der Liste. |
| rule24 | Community score green | 3 | GH + GL (GL eingeschränkt) | Der Community-Score des Projekts ist „grün", d. h. alle Community-Standards sind erfüllt. | `health_percentage` ≥ `min_health_percentage` (100). Ergänzt rule13 (Prio 2, Schwelle 60, einzelne Pflichtdateien) um die Prio-3-Information „vollständig". | Die Daten von rule13 wiederverwenden (ein Abruf pro Repo). `health_percentage` muss eine Zahl zwischen 0 und 100 sein. (GL) Der Wert wird wie bei rule13 selbst berechnet (7 gleich gewichtete Punkte), 100 heißt alle sieben erfüllt. | `GET /repos/{owner}/{repo}/community/profile`, Feld `health_percentage`. | Berechneter Wert, siehe rule13 (Dateien über die Tree-API und Projekt-`description`). |
| rule25 | Issue template | 3 | GH + GL | Für Issues gibt es mindestens ein Template. | Anzahl der Issue-Templates im Repo ≥ `minTemplates` (1). | Nur echte Templates zählen, leere Dateien nicht (`size > 0`). (GH) `.md`, `.yml` und `.yaml` in `.github/ISSUE_TEMPLATE/` (inkl. Issue Forms), aber nicht `config.yml` (konfiguriert nur die Auswahlseite). Dazu die Einzeldatei `ISSUE_TEMPLATE.md` (Wurzel, `docs`, `.github`). `includeOrgDefaults` (Standard true): ein vom Community-Profil gemeldetes Template aus dem `.github`-Repo der Organisation erfüllt die Regel ebenfalls; `minTemplates` wird dafür nicht geprüft, weil die Anzahl unbekannt ist. (GL) Nur `.md`-Dateien in `.gitlab/issue_templates/`. Templates auf Gruppen- oder Instanzebene sind per REST nicht erkennbar und werden ignoriert. | `GET /repos/{owner}/{repo}/contents/.github/ISSUE_TEMPLATE` (Verzeichnisliste, 404 ⇒ keins) und `GET /repos/{owner}/{repo}/contents/{path}` für Einzeldateien. Bei `includeOrgDefaults` zusätzlich `GET /repos/{owner}/{repo}/community/profile`, Feld `files.issue_template`. | `GET /projects/:id/repository/tree?path=.gitlab/issue_templates&ref={default_branch}&per_page=100`, Einträge mit `type === "blob"` und Endung `.md`. |
| rule26 | Old issues handled | 3 | GH + GL | Auch ältere Issues (älter als 18 Monate) werden noch bearbeitet. | Alte Issues sind vor mehr als `olderThanMonths` (18) Monaten erstellt. Bearbeitet heißt: in den letzten `activityDays` (180) geändert (Kommentar, Label, Statuswechsel, auch Schließen). Bearbeitet = alte Issues (offen oder geschlossen) mit Änderung in diesem Zeitraum. Unbearbeitet = alte, noch offene Issues ohne Änderung in diesem Zeitraum. Bearbeitet / (bearbeitet + unbearbeitet) ≥ `minHandledPercentage` (50 %) ⇒ erfüllt. Gibt es keine alten Issues, entscheidet `onNoOldIssues` (`pass`/`fail`, Standard `pass`). | Stichtage in Kalendermonaten und UTC berechnen. Pull/Merge Requests ausschließen. Grenze: Aktivität von Bots (z. B. Stale-Bot-Kommentare oder automatisches Schließen) lässt sich nicht von menschlicher Bearbeitung unterscheiden und kann das Ergebnis verfälschen. Issues deaktiviert (GH: 410, GL: `issues_enabled === false`) ⇒ `onNoOldIssues`. (GH) Search API: bei `incomplete_results === true` einmal wiederholen, sonst „nicht ermittelbar". Die Search API hat ein eigenes, kleines Rate-Limit (ca. 30 Requests pro Minute). | Search API, je Abfrage nur `total_count` (`per_page=1`): bearbeitet ⇔ `GET /search/issues?q=repo:{owner}/{repo} is:issue created:<{Stichtag} updated:>={Zeitraum}`, unbearbeitet ⇔ `... is:issue is:open created:<{Stichtag} updated:<{Zeitraum}` (Query URL-kodieren). | Bearbeitet ⇔ `GET /projects/:id/issues_statistics?created_before={Stichtag}&updated_after={Zeitraum}`, Feld `statistics.counts.all`, unbearbeitet ⇔ `GET /projects/:id/issues_statistics?created_before={Stichtag}&updated_before={Zeitraum}`, Feld `statistics.counts.opened`. |
| rule27 | No critical vulnerabilities | 0 | GH + GL (GL eingeschränkt) | Es gibt keine ungelösten Schwachstellen mit der Schwere „kritisch" (CVSS 9.0 und höher) im neuesten Release. | Ungelöste Schwachstellen mit CVSS ≥ 9.0 aus den `sources` (Standard `osv`, `alerts`) zählen. Anzahl ≤ `maxCritical` (0) ⇒ erfüllt. Überschreitet eine verfügbare Quelle die Grenze, ist die Regel nicht erfüllt. | Schwere aus dem CVSS-Score ableiten (kritisch ≥ 9.0, hoch 7.0 bis 8.9). Bei OSV den Score aus dem CVSS-Vektor in `severity` berechnen oder `database_specific.severity` verwenden. Einträge ohne Bewertung ignorieren und warnen, zurückgezogene (`withdrawn`) ebenfalls. Eine nicht verfügbare Quelle (kein Paket, 403, fehlende Lizenzstufe) überspringen; ist keine Quelle verfügbar, ist die Voraussetzung nicht erfüllt und die Regel wird übersprungen (Prio 0, Abschnitt 5). `alerts` beziehen sich auf den Default-Branch, nicht auf das Release. Die Daten gelten auch für rule28 und werden nur einmal abgerufen. | `osv`: neueste Version aus `GET https://registry.npmjs.org/{package}` (`dist-tags.latest`), dann `POST https://api.osv.dev/v1/query` mit Paketname, Ökosystem `npm` und Version. Liefert die Schwachstellen genau dieses Releases, braucht `npmPackage` (aktuell nur npm). `alerts`: `GET /repos/{owner}/{repo}/dependabot/alerts?state=open&severity=critical,high&per_page=100`, alle Seiten. Der Token braucht Zugriff auf Dependabot-Alerts, bei fremden Repos meist 403 oder 404. | `osv` wie bei GitHub (plattformunabhängig). `alerts`: Vulnerability Report, nur in der Stufe Ultimate. GraphQL `project(fullPath) { vulnerabilitySeveritiesCount { critical high } }` (Rolle Developer, vor dem Einsatz verifizieren). Ohne Ultimate ist `alerts` nicht verfügbar. |
| rule28 | High vulnerabilities | 0 | GH + GL (GL eingeschränkt) | Es gibt nur wenige ungelöste Schwachstellen mit der Schwere „hoch" (CVSS 7.0 bis 8.9). | Ungelöste Schwachstellen mit CVSS 7.0 bis 8.9 aus den `sources` zählen. Anzahl ≤ `maxHigh` (3) ⇒ erfüllt. | Wie rule27 (gleiche Daten, anderer Bereich). Kritische Schwachstellen zählen hier nicht mit, die deckt rule27 ab. | Wie rule27. | Wie rule27. |
| rule29 | Active maintainers | 1 | GH + GL (GL eingeschränkt) | Genügend Personen mit Merge-Rechten sind aktiv, damit es keinen Single Point of Failure gibt. | Anzahl verschiedener aktiver Maintainer ≥ `min` (2). Aktiv heißt: in den letzten `activityDays` (180) einen PR/MR gemergt oder auf den Default-Branch committet. | Merge-Rechte sind bei fremden Projekten nicht abfragbar, deshalb Näherung über beobachtete Aktivität. Bots ausschließen (`excludeBots`, Standard true) und das GitHub-Konto `web-flow` nicht zählen. Dieselbe Person nur einmal zählen. Grenze: ein Maintainer ohne Aktivität im Zeitraum wird nicht erkannt. Ein Fehlschlag nennt die gefundene Anzahl und die Benutzernamen, aber nie E-Mail-Adressen. | GraphQL (`octokit.graphql`): `repository(owner, name) { pullRequests(states: MERGED, first: 100, orderBy: {field: UPDATED_AT, direction: DESC}) { nodes { mergedAt mergedBy { login __typename } } } defaultBranchRef { target { ... on Commit { history(since: $since, first: 100) { nodes { committer { user { login } } } } } } } }`. Nach `mergedAt` filtern. Weitere Seiten lesen, bis `min` Personen gefunden sind oder der Zeitraum abgedeckt ist (`updatedAt` des letzten PR vor `since`); nach 30 Seiten ⇒ „nicht ermittelbar". | `GET /projects/:id/merge_requests?state=merged&updated_after={ISO-Datum}&per_page=100`, Feld `merge_user` (ältere GL-Versionen: `merged_by`). Commits: `GET /projects/:id/repository/commits?ref_name={default_branch}&since={ISO-Datum}&per_page=100`, Felder `committer_name`, `committer_email`. Commits lassen sich keinem Konto zuordnen, deshalb wird dieselbe Person an Name und E-Mail erkannt: ein Committer ist der Benutzer eines Merges, wenn sein Name dem Benutzernamen oder Anzeigenamen entspricht oder der Teil der E-Mail vor `@` dem Benutzernamen; Committer mit gleichem Namen oder gleicher E-Mail sind eine Person. Im Zweifel zählt eine Person weniger. Grenze: weichen Name und E-Mail ab, zählt dieselbe Person doppelt. |
| rule30 | OpenSSF Scorecard | 2 | GH + GL (GL eingeschränkt) | Der aggregierte OpenSSF-Scorecard-Wert erreicht die Schwelle. | Gesamtwert `score` (0 bis 10) ≥ `minScore` (5). Kein Ergebnis vorhanden ⇒ `onNoScore` (`fail`/`skip`, Standard `skip`: die meisten Repos haben kein veröffentlichtes Ergebnis, das sagt nichts über ihre Sicherheit). | `score` muss eine Zahl zwischen 0 und 10 sein. Ist `date` älter als 180 Tage, Warnung loggen (veraltete Daten). 404 ⇒ Projekt nicht im Datensatz, also kein Ergebnis. | `GET https://api.securityscorecards.dev/projects/github.com/{owner}/{repo}`, Felder `score`, `date` (per `fetch`, kein Token). | Der öffentliche Dienst führt nach bisherigem Wissen nur GitHub-Projekte (vor dem Einsatz für `gitlab.com/{owner}/{repo}` verifizieren). Alternativ die Scorecard-CLI selbst ausführen (`scorecard --repo=gitlab.com/{owner}/{repo} --format=json`, Token `GITLAB_AUTH_TOKEN`), Feld `score`. Das ist ein zusätzliches Werkzeug. |
| rule31 | Release cadence | 2 | GH + GL | Das Projekt veröffentlicht regelmäßig Releases. | Anzahl veröffentlichter Releases in den letzten `windowDays` (365) ≥ `minReleases` (2). Mit `includeNpmVersions` (Standard true) und `npmPackage` zählen auch die auf npm veröffentlichten Versionen (ohne Pre-Releases, außer mit `includePrereleases`); erfüllt, wenn GitHub-/GitLab-Releases ODER npm-Versionen die Schwelle erreichen. Nicht addieren, sonst zählt dieselbe Version doppelt. | Das Veröffentlichungsdatum zählt, nicht das Datum des Tags. Nur Releases, keine bloßen Tags. (GH) Drafts nie zählen, Pre-Releases nur mit `includePrereleases` (Standard false). (GL) Releases mit `upcoming_release === true` nicht zählen. Nur die neuesten 300 Releases laden (wie rule12). Ist die Grenze erreicht, die Schwelle auch mit npm nicht erfüllt und das älteste geladene Release noch im Zeitraum ⇒ „nicht ermittelbar". Daten mit rule12 gemeinsam abrufen. | `GET /repos/{owner}/{repo}/releases`, Feld `published_at`. | `GET /projects/:id/releases`, Feld `released_at`. |
| rule32 | Issue response time | 2 | GH + GL (GL eingeschränkt) | Neue Issues bekommen zügig eine erste Antwort von einem Maintainer. | Die letzten `issuesToCheck` (20) Issues betrachten, die in den letzten `days` (365) erstellt wurden und älter als `graceDays` (14, ohne Angabe 7) sind. Ein Issue gilt als beantwortet, wenn ein Maintainer innerhalb `responseDays` (7) nach der Erstellung kommentiert hat. Mit `excludeTeam` (Standard true) zählen Issues nicht, die das Team selbst oder ein Bot eröffnet hat (oft Merkposten, die niemand beantworten muss); sie werden vor `issuesToCheck` aussortiert. Anteil beantworteter Issues ≥ `minRespondedPercentage` (70 %) ⇒ erfüllt. Keine Issues im Zeitraum ⇒ `onNoIssues` (`pass`/`fail`, Standard `pass`). | Kommentare des Issue-Autors, von Bots und Systemnotizen zählen nicht. Pull/Merge Requests ausschließen. Issues deaktiviert ⇒ `onNoIssues`. Maintainer: (GH) `authorAssociation` ∈ {`OWNER`, `MEMBER`, `COLLABORATOR`}, dazu die aktiven Maintainer der letzten 180 Tage (wie rule29) und die Autoren der in dieser Zeit gemergten PRs ohne Bots, weil GitHub Teammitglieder mit privater Org-Mitgliedschaft als `CONTRIBUTOR` zeigt und Team-Entwickler oft PRs schreiben, die andere mergen. (GL) Projektmitglied mit Rolle Developer oder höher (`access_level >= 30`); die Mitgliederliste einmal abrufen und cachen, ist sie nicht lesbar (403) ⇒ „nicht ermittelbar". `issuesToCheck` ist auf 50 begrenzt, weil auf GL pro Issue ein Aufruf nötig ist. | GraphQL (`octokit.graphql`): `repository(owner, name) { issues(first: 50, orderBy: {field: CREATED_AT, direction: DESC}) { nodes { createdAt author { login } comments(first: 20) { nodes { createdAt authorAssociation author { login __typename } } } } } }`. | `GET /projects/:id/issues?created_after={ISO-Datum}&order_by=created_at&sort=desc&per_page={issuesToCheck}`. Je Issue `GET /projects/:id/issues/:iid/notes?sort=asc&order_by=created_at`, Felder `author`, `system`, `created_at`. Mitglieder: `GET /projects/:id/members/all`, Feld `access_level`. |
| rule33 | Dependency freshness | 2 | GH + GL | Die meisten direkten Abhängigkeiten sind auf einer aktuellen Major-Version. | Von den direkten Abhängigkeiten des neuesten Releases lässt bei mindestens `minCurrentPercentage` (80 %) die Version-Range die aktuelle Major-Version der Abhängigkeit zu. | Aktuell nur npm (`ecosystem`). Quelle ist das veröffentlichte Paket, nicht der Quellcode des Repos, daher ist `npmPackage` nötig. Fehlt es, entscheidet `onMissingPackage` (`fail`/`skip`, Standard `skip`). `devDependencies` nur mit `includeDevDependencies` (Standard false). Aktuelle Version je Abhängigkeit ist `dist-tags.latest`; mit einer Semver-Bibliothek prüfen, ob die Range die Major-Version von `latest` zulässt. Ranges ohne Semver (Git-URL, `file:`, `workspace:`) überspringen. Höchstens `maxDependencies` (100) prüfen, ohne Abhängigkeiten ⇒ erfüllt. Pro Abhängigkeit ein Aufruf, daher parallele Abrufe begrenzen. | npm Registry: `GET https://registry.npmjs.org/{package}` (Felder `dist-tags.latest`, `versions[latest].dependencies`), je Abhängigkeit `GET https://registry.npmjs.org/{dependency}` (`dist-tags.latest`). Header `Accept: application/vnd.npm.install-v1+json` für kompakte Antworten. Keine Auth. | Identisch, die npm Registry ist plattformunabhängig. |
| rule34 | Code of conduct | 3 | GH + GL | Das Projekt hat einen Verhaltenskodex. | Datei `filename` (`CODE_OF_CONDUCT.md`) existiert in einem der `searchPaths`. | Wie rule18: nur 404 ⇒ `false`, Datei-Typ prüfen, `requireNonEmpty`. (GH) `includeOrgDefaults` (Standard true): meldet das Community-Profil `files.code_of_conduct` oder `files.code_of_conduct_file`, erfüllt das die Regel ebenfalls (andere Endung oder Default aus dem `.github`-Repo der Organisation). Überschneidung mit dem Flag `code_of_conduct` in rule13: dort Teil des Health-Scores, hier eigenständig. | `GET /repos/{owner}/{repo}/contents/{path}`. Bei `includeOrgDefaults` zusätzlich `GET /repos/{owner}/{repo}/community/profile`. | `GET /projects/:id/repository/files/{file_path}?ref={default_branch}`, wie rule18. |
| rule35 | Contribution guide | 2 | GH + GL | Eine CONTRIBUTING-Datei erklärt, wie man beiträgt. | Datei `filename` (`CONTRIBUTING.md`) existiert in einem der `searchPaths`. | Wie rule34. (GH) `includeOrgDefaults`: Community-Profil `files.contributing` nicht `null`. Überschneidung mit dem Flag `contributing` in rule13. | `GET /repos/{owner}/{repo}/contents/{path}`. Bei `includeOrgDefaults` zusätzlich `GET /repos/{owner}/{repo}/community/profile`, Feld `files.contributing`. | `GET /projects/:id/repository/files/{file_path}?ref={default_branch}`, wie rule18. |
| rule36 | Private vulnerability reporting | 3 | nur GH | Schwachstellen können privat über den Security-Tab des Repositorys gemeldet werden, auch ohne SECURITY.md. | Private Meldung von Schwachstellen ist aktiviert ⇒ erfüllt. | Für öffentliche Repos mit jedem Token und auch anonym lesbar. Gilt nur für `component` und `tooling`, wie rule18. | `GET /repos/{owner}/{repo}/private-vulnerability-reporting`, Feld `enabled`. | Nicht prüfbar: GitLab hat keine vergleichbare Einstellung. Die Regel wird für GL-Repos übersprungen. |
| rule37 | Issue closure rate | 3 | GH + GL | Die meisten im letzten Jahr eröffneten Issues sind geschlossen. | Von den Issues, die in den letzten `days` (365) erstellt wurden, ist der Anteil geschlossener ≥ `minClosedPercentage` (60 %). Keine Issues im Zeitraum ⇒ `onNoIssues` (`pass`/`fail`, Standard `pass`). | Pull/Merge Requests ausschließen. Issues deaktiviert ⇒ `onNoIssues`. Zwei Zählabfragen (gesamt, geschlossen) statt alle Issues zu laden. Schließen durch einen Stale-Bot zählt als geschlossen, siehe rule26. | Search API, je Abfrage nur `total_count` (`per_page=1`): `GET /search/issues?q=repo:{owner}/{repo} is:issue created:>={Zeitraum}` (gesamt) und mit zusätzlichem `is:closed` (geschlossen). | `GET /projects/:id/issues_statistics?created_after={Zeitraum}`, Felder `statistics.counts.all` (gesamt) und `closed` (geschlossen). |
| rule38 | Default branch activity | 2 | GH + GL | Der Default-Branch (z. B. main) hat kürzlich einen Commit erhalten. | Datum des neuesten Commits auf dem Default-Branch ≥ `jetzt − last_commit_days` (90 Tage) ⇒ erfüllt. | Das Committer-Datum zählt, nicht das Autor-Datum, weil das Autor-Datum bei Rebase, Cherry-Pick und gemergten PRs weit zurückliegen kann. Merge-Commits zählen. Das Datum muss gültig sein, ein Datum in der Zukunft (Zeitversatz) zählt als aktuell. Leeres Repo (GH: 409 „Git Repository is empty", GL: leere Liste) ⇒ `false`. `excludeBots` (Standard false): Commits von Bots ignorieren und den neuesten Commit eines Menschen suchen, dafür höchstens die letzten 30 Commits laden (GL: Bot-Erkennung nur heuristisch am Namen). Unterschied zu rule16: dort zählt auf GH jeder Push in irgendeinen Branch. | `GET /repos/{owner}/{repo}/commits?sha={default_branch}&per_page=1` (bei `excludeBots` `per_page=30`), Feld `commit.committer.date`. Bot ⇔ `author.type === "Bot"`. | `GET /projects/:id/repository/commits?ref_name={default_branch}&per_page=1` (bei `excludeBots` `per_page=30`), Feld `committed_date`. |
| rule39 | Security checks configured | 1 | GH + GL | Automatische Sicherheitsprüfungen sind im Repo eingerichtet (Abhängigkeits-Updates wie Dependabot oder Renovate, Code-Scanning). Es werden nur öffentlich lesbare Daten verwendet. Das Gegenstück mit Admin-Recht ist rule22. | Jeder Eintrag in `checks` (Standard `dependencyUpdates`, `codeScanning`) wird einzeln geprüft. `mode` `any` (mindestens ein Check eingerichtet, Standard) oder `all` (alle eingerichtet) ⇒ erfüllt. | Eine Konfigurationsdatei allein beweist nicht, dass der Dienst läuft; Dateien müssen nicht leer sein. 404 bei einem Check ⇒ dieser Check ist nicht eingerichtet. 403, 429 und 5xx machen ihn „nicht ermittelbar": bei `any` zählen die übrigen Checks, bei `all` ist das Ergebnis `false` mit `error`. Die Check-Namen sind plattformneutral (siehe Spalten GitHub und GitLab). (GH) Für `codeScanning` genügt bei öffentlichen Repos der Scope `public_repo`, sonst `security_events`. | `dependencyUpdates` ⇔ Datei `.github/dependabot.yml` oder `.github/dependabot.yaml` oder eine Renovate-Konfiguration (`renovate.json`, `renovate.json5`, `.renovaterc`, `.renovaterc.json`, `.github/renovate.json`, `.github/renovate.json5`) über `GET /repos/{owner}/{repo}/contents/{path}`. `codeScanning` ⇔ `GET /repos/{owner}/{repo}/code-scanning/analyses?per_page=1` nicht leer. | `dependencyUpdates` ⇔ Renovate-Konfiguration (wie links, zusätzlich `.gitlab/renovate.json`) über `GET /projects/:id/repository/files/{file_path}?ref={default_branch}`. `codeScanning` ⇔ `.gitlab-ci.yml` bindet das Template `Security/SAST.gitlab-ci.yml` oder `Jobs/SAST.gitlab-ci.yml` ein. Prüfung per Textsuche in der Datei; Includes aus anderen Dateien werden so nicht aufgelöst (optional `GET /projects/:id/ci/lint?include_merged_yaml=true`, vor dem Einsatz verifizieren). |
| rule40 | README has content | 1 | GH + GL | Das Projekt hat eine README, die zumindest etwas Text enthält. | README existiert UND Länge ≥ `minLength` (10). Keine README (404) ⇒ nicht erfüllt. | Länge wie bei rule11 am dekodierten und getrimmten Text messen. Die README wird für rule11 und rule40 nur einmal geladen. Die ausreichende Länge prüft rule11. | Wie rule11. | Wie rule11. |
| rule41 | License present | 1 | GH + GL (GL eingeschränkt) | Das Projekt nennt eine Lizenz, die die Plattform erkennt. | Lizenz im Projektobjekt erkannt ODER (mit `acceptLicenseFiles`, Standard true) eine nicht leere Datei aus `filenames` (`LICENSE`, `LICENSE.md`, `LICENSE.txt`, `COPYING`) im Wurzelverzeichnis oder ein Ordner `LICENSES/` mit Dateien (REUSE) ⇒ erfüllt. | Jede Lizenz zählt, auch Creative Commons für Guidance-Projekte; welche Lizenzen erlaubt sind, prüft rule5. Die Plattform erkennt nicht jede Lizenz (GH `NOASSERTION`, GL `other`), z. B. mehrere Lizenzen nach REUSE; dann entscheiden die Dateien. Die Dateien werden nur abgefragt, wenn keine Lizenz erkannt wurde. | `GET /repos/{owner}/{repo}`, Feld `license.spdx_id` (gecacht); sonst `GET /repos/{owner}/{repo}/contents/{path}`. | `GET /projects/:id?license=true`, Feld `license.key` (gecacht); sonst `GET /projects/:id/repository/files/{file_path}?ref={default_branch}` und `.../repository/tree?path=LICENSES`. |
| rule42 | Changelog | 3 | GH + GL | Änderungen sind in einem Changelog oder in den Release Notes beschrieben. | Die neueste Release hat Release Notes (`acceptReleaseNotes`, Standard true) ODER eine Datei aus `filenames` (`CHANGELOG.md`, `CHANGES.md`, `HISTORY.md`) liegt in einem der `searchPaths` (`""`, `docs`) und ist nicht leer ⇒ erfüllt. | Die neueste Release nach Veröffentlichungsdatum; Release Notes aus Leerzeichen zählen nicht. Die Release-Liste wird mit rule12 und rule31 geteilt und zuerst geprüft. | `GET /repos/{owner}/{repo}/releases`, Feld `body`; Dateien über `GET /repos/{owner}/{repo}/contents/{path}`. | `GET /projects/:id/releases`, Feld `description`; Dateien über `GET /projects/:id/repository/files/{file_path}?ref={default_branch}`. |
| rule43 | Package maintained | 2 | GH + GL | Das npm-Paket wird gepflegt. | Die Version des Dist-Tags `latest` ist nicht als `deprecated` markiert UND wurde vor höchstens `maxAgeDays` (730) Tagen veröffentlicht ⇒ erfüllt. Ohne `npmPackage` entscheidet `onMissingPackage` (`skip`/`fail`, Standard `skip`). | Paket unbekannt (404) ⇒ nicht erfüllt; andere Fehler ⇒ nicht ermittelbar. Das Registry-Dokument wird mit rule17 und rule48 geteilt. | npm-Registry: `GET https://registry.npmjs.org/{package}`, Felder `dist-tags.latest`, `time[latest]`, `versions[latest].deprecated`. | Wie GitHub. |
| rule44 | Bus factor | 2 | GH + GL (GL eingeschränkt) | Nicht fast alle Commits stammen von einer Person. | Anteil der Commits des Contributors mit den meisten Commits ≤ `maxTopSharePercentage` (80 %) ⇒ erfüllt. Keine Commits ⇒ nicht erfüllt. | Bots ausschließen (`excludeBots`, Standard true). Die Contributor-Liste wird mit rule4 geteilt. (GH) Die API zählt nur die ersten 500 Autoren mit Konto. (GL) Gezählt wird nach Name und E-Mail, dieselbe Person kann mehrfach erscheinen. | `GET /repos/{owner}/{repo}/contributors`, Feld `contributions`. | `GET /projects/:id/repository/contributors`, Feld `commits`. |
| rule45 | Owned by an organization | 2 | GH + GL | Das Projekt gehört einer Organisation oder Gruppe, nicht einem persönlichen Konto. | Besitzer ist eine Organisation (GH) bzw. Gruppe (GL) ⇒ erfüllt. | Ein persönliches Konto hängt an einer Person; eine Organisation überdauert Personalwechsel. | `GET /repos/{owner}/{repo}`, `owner.type === "Organization"` (gecacht). | `GET /projects/:id`, `namespace.kind === "group"` (gecacht). |
| rule46 | Not a fork | 2 | GH + GL | Das Projekt ist das Original, keine Abspaltung. | Das Projekt ist kein Fork ⇒ erfüllt. | Ein Fork ist oft eine Kopie für eigene Änderungen; bewertet werden sollte meist das Original. | `GET /repos/{owner}/{repo}`, Feld `fork` (gecacht). | `GET /projects/:id`, Feld `forked_from_project` (gecacht). |
| rule47 | Documentation | 2 | GH + GL (GL eingeschränkt) | Das Projekt hat eine Dokumentation. | Ein Ordner aus `docsPaths` (`docs`, `doc`, `documentation`) ist nicht leer ODER (mit `acceptWebsite`, Standard true) das Projekt nennt eine Homepage oder hat eine Pages-Seite ODER (nur Projekttyp `guidance`) die README hat mindestens `guidanceReadmeMinLength` (2000) Zeichen ⇒ erfüllt. | Bei Guidance-Projekten ist der Inhalt oft selbst die Dokumentation und liegt in eigenen Ordnern statt in `docs/`; 0 schaltet das aus. Ob die Website erreichbar ist, prüft rule19. Pages-Abfrage und README werden mit rule19 bzw. rule11 und rule40 geteilt. | `GET /repos/{owner}/{repo}/contents/{path}`; Feld `homepage`; `GET /repos/{owner}/{repo}/pages`. | `GET /projects/:id/repository/tree?path={path}`; Pages über `GET /projects/:id/pages`. GL hat kein Homepage-Feld. |
| rule48 | npm license matches | 2 | GH + GL | Das npm-Paket steht unter derselben Lizenz wie das Repository. | Lizenz der Version `latest` gleich der Repo-Lizenz (ohne Beachtung der Groß- und Kleinschreibung) ⇒ erfüllt. Eine fehlende Lizenz auf einer Seite ⇒ nicht erfüllt. Ohne `npmPackage` entscheidet `onMissingPackage` (`skip`/`fail`, Standard `skip`). | Lizenz als Text oder in der alten Form `{ "type": … }`. SPDX-Ausdrücke wie `(MIT OR Apache-2.0)` werden als Text verglichen. Paket unbekannt (404) ⇒ nicht erfüllt. | npm-Registry: `versions[latest].license`, sonst `license`; Repo-Lizenz wie rule5. | Wie GitHub. |
| rule49 | Merged feature branches | 2 | GH + GL | Änderungen kommen über Feature-Branches ins Projekt, die als PR/MR gemergt und damit prüfbar werden, statt direkt auf den Hauptbranch zu gehen. Wichtig vor allem bei KI-gestützter Entwicklung. | Anzahl der in den letzten `days` (365) Tagen gemergten PRs/MRs ≥ `min` (5) ⇒ erfüllt. Mit `excludeBots` (Standard true) zählen PRs/MRs von Bots (z. B. Dependabot, Renovate) nicht. | Gelesen werden die 100 zuletzt aktualisierten gemergten PRs/MRs, daher ist `min` auf 100 begrenzt; nach `mergedAt` filtern. (GH) Bot: `author.__typename === "Bot"` oder Login endet auf `[bot]` bzw. beginnt mit `renovate`/`dependabot`. (GL) Bot nur heuristisch über den Benutzernamen. Die Liste wird mit rule32 geteilt. | GraphQL: `repository(owner, name) { pullRequests(states: MERGED, first: 100, orderBy: {field: UPDATED_AT, direction: DESC}) { nodes { mergedAt author { login __typename } } } }`. | `GET /projects/:id/merge_requests?state=merged&order_by=updated_at&sort=desc&per_page=100`, Felder `merged_at`, `author.username`. |

### 2.1 Komplexität der Aufgaben

Die Projektseite zeigt für gelbe und rote Projekte über den Info-Button neben dem Score, was bis Blau und Grün zu tun ist. Jede Regel hat dafür in `config.json` eine `complexity`. Sie ist eine allgemeine Einschätzung und hängt nicht vom Projekt ab; auf Status und Score hat sie keinen Einfluss.

| Wert | Kriterium | Beispiele |
| --- | --- | --- |
| `low` | Ohne nennenswerten Aufwand machbar: eine Datei anlegen, eine Einstellung ändern oder ein Arbeitsprinzip einhalten. | Issue-Template, SECURITY.md, Branch-Schutz, Webseite mit GitHub Pages, Feature-Branches |
| `medium` | Mehrere Schritte, Arbeit am Code oder regelmäßiger Fleiß, vom Projekt selbst leistbar. | CI-Pipeline, Abhängigkeiten aktualisieren, Issues zügig beantworten |
| `high` | Das Projekt kann es nicht allein erreichen: Es hängt von anderen Personen, Organisationen oder von der Zeit ab. | weiterer Maintainer, Übernahme durch eine Organisation, Stars, Lizenzwechsel (Zustimmung aller Beteiligten), Mindestalter |

Einstufung je Regel (Werte aus `config.json`):

| Regel | Titel | Komplexität |
| --- | --- | --- |
| rule1 | Number of branches | `low` |
| rule2 | Number of protected branches | `low` |
| rule3 | Share of open issues | `medium` |
| rule4 | Number of contributors | `high` |
| rule5 | License | `high` |
| rule6 | Wiki has content | `low` |
| rule7 | Forks | `high` |
| rule8 | Stars | `high` |
| rule9 | Watching | `high` |
| rule10 | Project is not archived nor disabled | `low` |
| rule11 | Readme available | `low` |
| rule12 | Releases available | `low` |
| rule13 | Community health | `low` |
| rule14 | Main branch is protected | `low` |
| rule15 | Project age | `high` |
| rule16 | Last update | `low` |
| rule17 | NPM downloads | `high` |
| rule18 | Check for security | `low` |
| rule19 | Website available | `low` |
| rule20 | CI workflow | `medium` |
| rule21 | PR/MR checked by CI | `medium` |
| rule22 | Security alerts active | `low` |
| rule23 | Project board assigned | `low` |
| rule24 | Community score green | `low` |
| rule25 | Issue template | `low` |
| rule26 | Old issues handled | `medium` |
| rule27 | No critical vulnerabilities | `medium` |
| rule28 | High vulnerabilities | `medium` |
| rule29 | Active maintainers | `high` |
| rule30 | OpenSSF Scorecard | `medium` |
| rule31 | Release cadence | `medium` |
| rule32 | Issue response time | `medium` |
| rule33 | Dependency freshness | `medium` |
| rule34 | Code of conduct | `low` |
| rule35 | Contribution guide | `low` |
| rule36 | Private vulnerability reporting | `low` |
| rule37 | Issue closure rate | `medium` |
| rule38 | Default branch activity | `low` |
| rule39 | Security checks configured | `low` |
| rule40 | README has content | `low` |
| rule41 | License present | `low` |
| rule42 | Changelog | `low` |
| rule43 | Package maintained | `low` |
| rule44 | Bus factor | `high` |
| rule45 | Owned by an organization | `high` |
| rule46 | Not a fork | `medium` |
| rule47 | Documentation | `low` |
| rule48 | npm license matches | `low` |
| rule49 | Merged feature branches | `low` |

## 3. JSON-Schema für `config.json`

Das Schema (JSON Schema 2020-12) beschreibt `config.json` aus der Regeltabelle und steuert die Regeln:

- `rules.ruleN.enabled` schaltet eine Regel global an oder aus (Semantik siehe Abschnitt 1, „An/Aus").
- `rules.ruleN.platforms` (optional) begrenzt die Regel auf GitHub, GitLab oder beide. Wirksam ist die Schnittmenge mit der Plattformunterstützung aus Abschnitt 2 (rule9 läuft nie auf GL).
- `rules.ruleN.projectTypes` (optional) begrenzt die Regel auf Projekttypen (`component`: wird Teil dessen, was ausgeliefert wird; `tooling`: zum Entwickeln, Bauen oder Betreiben genutzt, nicht ausgeliefert; `guidance`: Governance, Richtlinien, Technologie-Radar, Audit). Ohne Angabe gilt die Regel für alle Typen. Der Typ ändert die Prio nicht: die Regel wird angewendet oder nicht. In der Standardkonfiguration gelten rule5, rule45 und rule48 nur für `component`; rule4, rule6, rule12, rule17, rule18, rule20, rule21, rule25, rule27, rule28, rule29, rule30, rule31, rule32, rule33, rule36, rule39, rule42, rule43, rule44 nur für `component` und `tooling`. rule47 gilt für alle Typen.
- `rules.ruleN.prio` (0–3) legt fest, wie schwer ein Fehlschlag wiegt. 0 nimmt die Regel aus dem Gesamtstatus, vorgesehen vor allem für bedingte Regeln (Abschnitt 5).
- `rules.ruleN.config` enthält die Schwellwerte und die optionalen Validierungen aus Abschnitt 2.
- Alle 49 Regeln sind Pflicht, damit der Zustand explizit bleibt. Wer eine Regel nicht will, setzt `enabled: false`.
- Unbekannte Schlüssel sind verboten (`additionalProperties: false`), damit Tippfehler auffallen. Eine neue Regel braucht deshalb auch einen Eintrag im Schema.
- `default` ist nur eine Annotation. Der Code muss den Wert selbst einsetzen, wenn der Schlüssel fehlt.

Beispiel: rule6 und rule9 abschalten, rule12 auch Pre-Releases zählen lassen, rule14 nur auf GitHub prüfen:

```json
{ "rules": {
    "rule6":  { "enabled": false, "prio": 3, "title": "Wiki has content", "description": "Check if Wiki available", "config": { "available": true } },
    "rule9":  { "enabled": false, "prio": 3, "title": "Watching", "description": "Min number of watchers", "config": { "min": 20 } },
    "rule12": { "enabled": true,  "prio": 2, "title": "Releases available", "description": "Project has releases", "config": { "min": 1, "includePrereleases": true } },
    "rule14": { "enabled": true,  "platforms": ["github"], "prio": 1, "title": "Main branch is protected", "description": "Main branch is protected", "config": {} }
} }
```

(Im Beispiel fehlen die übrigen Regeln. Gültig ist nur eine vollständige Datei mit allen 41 Regeln.)

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "Repo health check: config.json",
  "type": "object",
  "required": ["rules"],
  "additionalProperties": false,
  "properties": {
    "$schema": { "type": "string" },
    "config": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "customRulesOverride": {
          "type": "object",
          "additionalProperties": false,
          "properties": { "path": { "type": "string" } }
        }
      }
    },
    "rules": {
      "type": "object",
      "additionalProperties": { "$ref": "#/$defs/ruleBase", "description": "Rule provided by a plugin listed in pluginRules; its id is the key." },
      "required": ["rule1","rule2","rule3","rule4","rule5","rule6","rule7","rule8","rule9","rule10","rule11","rule12","rule13","rule14","rule15","rule16","rule17","rule18","rule19","rule20","rule21","rule22","rule23","rule24","rule25","rule26","rule27","rule28","rule29","rule30","rule31","rule32","rule33","rule34","rule35","rule36","rule37","rule38","rule39","rule40","rule41","rule42","rule43","rule44","rule45","rule46","rule47","rule48","rule49"],
      "properties": {
        "rule1":  { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 3 }, "config": {
          "type": "object", "additionalProperties": false, "required": ["min"],
          "properties": {
            "min": { "$ref": "#/$defs/posInt" },
            "ignoreBranchPatterns": { "$ref": "#/$defs/globList", "default": ["dependabot/*", "renovate/*"] }
          } } } } ] },
        "rule2":  { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": {
          "type": "object", "additionalProperties": false, "required": ["minProtectedBranches"],
          "properties": {
            "minProtectedBranches": { "$ref": "#/$defs/posInt" },
            "branchPatterns": { "$ref": "#/$defs/globList", "default": ["*"] }
          } } } } ] },
        "rule3":  { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 3 }, "config": {
          "type": "object", "additionalProperties": false, "required": ["days", "maxOpenPercentage"],
          "properties": {
            "days": { "$ref": "#/$defs/posInt" },
            "maxOpenPercentage": { "type": "integer", "minimum": 0, "maximum": 100 },
            "excludePullRequests": { "type": "boolean", "default": true, "description": "Nur GitHub." },
            "onIssuesDisabled": { "enum": ["pass", "fail"], "default": "pass" },
            "onNoIssues": { "enum": ["pass", "fail"], "default": "pass" }
          } } } } ] },
        "rule4":  { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": {
          "type": "object", "additionalProperties": false, "required": ["min"],
          "properties": {
            "min": { "$ref": "#/$defs/nonNegInt" },
            "excludeBots": { "type": "boolean", "default": true }
          } } } } ] },
        "rule5":  { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 1 }, "config": {
          "type": "object", "additionalProperties": false, "required": ["licenses"],
          "properties": {
            "licenses": {
              "type": "array", "minItems": 1, "uniqueItems": true,
              "items": { "type": "string", "pattern": "^[A-Za-z0-9.+-]+$", "not": { "enum": ["NOASSERTION", "NONE"] } }
            }
          } } } } ] },
        "rule6":  { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 3 }, "config": {
          "type": "object", "additionalProperties": false, "required": ["available"],
          "properties": {
            "available": { "type": "boolean" },
            "requireContent": { "type": "boolean", "default": false },
            "onDisabled": { "enum": ["pass", "fail"], "default": "fail", "description": "Ergebnis, wenn available = true ist, das Wiki aber deaktiviert ist." }
          } } } } ] },
        "rule7":  { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 3 }, "config": { "$ref": "#/$defs/minOnly" } } } ] },
        "rule8":  { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": { "$ref": "#/$defs/minOnly" } } } ] },
        "rule9":  { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 3 }, "config": { "$ref": "#/$defs/minOnly" } } } ] },
        "rule10": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 1 }, "config": {
          "type": "object", "additionalProperties": false, "required": ["archived", "disabled"],
          "properties": {
            "archived": { "type": "boolean" },
            "disabled": { "type": "boolean", "description": "Auf GitLab ohne Wirkung." },
            "requirePublic": { "type": "boolean", "default": false }
          } } } } ] },
        "rule11": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": {
          "type": "object", "additionalProperties": false, "required": ["minLength"],
          "properties": {
            "minLength": { "$ref": "#/$defs/nonNegInt" }
          } } } } ] },
        "rule12": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": {
          "type": "object", "additionalProperties": false, "required": ["min"],
          "properties": {
            "min": { "$ref": "#/$defs/nonNegInt" },
            "includePrereleases": { "type": "boolean", "default": false, "description": "Nur GitHub." }
          } } } } ] },
        "rule13": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": {
          "type": "object", "additionalProperties": false, "required": ["min_health_percentage"],
          "properties": {
            "min_health_percentage": { "type": "integer", "minimum": 0, "maximum": 100 },
            "code_of_conduct": { "type": "boolean", "default": false },
            "contributing": { "type": "boolean", "default": false },
            "issue_template": { "type": "boolean", "default": false },
            "pull_request_template": { "type": "boolean", "default": false },
            "license": { "type": "boolean", "default": false },
            "readme": { "type": "boolean", "default": false }
          } } } } ] },
        "rule14": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 1 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "acceptRulesets": { "type": "boolean", "default": true, "description": "Nur GitHub." },
            "minRequiredApprovals": { "type": "integer", "minimum": 0, "maximum": 6, "default": 0, "description": "Nur GitHub." },
            "disallowForcePushes": { "type": "boolean", "default": false },
            "disallowDeletions": { "type": "boolean", "default": false, "description": "Auf GitLab implizit erfüllt." }
          } } } } ] },
        "rule15": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 1 }, "config": {
          "type": "object", "additionalProperties": false, "required": ["min_days_old"],
          "properties": { "min_days_old": { "$ref": "#/$defs/nonNegInt" } } } } } ] },
        "rule16": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 3 }, "config": {
          "type": "object", "additionalProperties": false, "required": ["last_updated_days"],
          "properties": {
            "last_updated_days": { "$ref": "#/$defs/posInt" },
            "dateField": { "enum": ["lastCodeActivity", "lastProjectActivity"], "default": "lastCodeActivity" }
          } } } } ] },
        "rule17": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": {
          "type": "object", "additionalProperties": false, "required": ["downloads"],
          "properties": {
            "downloads": { "$ref": "#/$defs/nonNegInt" },
            "last-year": { "type": "boolean", "default": false },
            "last-month": { "type": "boolean", "default": false },
            "last-week": { "type": "boolean", "default": false },
            "verifyRepositoryLink": { "type": "boolean", "default": true },
            "onMissingPackage": { "enum": ["fail", "skip"], "default": "fail" }
          },
          "anyOf": [
            { "required": ["last-year"],  "properties": { "last-year":  { "const": true } } },
            { "required": ["last-month"], "properties": { "last-month": { "const": true } } },
            { "required": ["last-week"],  "properties": { "last-week":  { "const": true } } }
          ] } } } ] },
        "rule18": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 1 }, "config": { "$ref": "#/$defs/communityFile" } } } ] },
        "rule19": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 3 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "requireWebsite": { "type": "boolean", "default": true },
            "sources": {
              "type": "array", "minItems": 1, "uniqueItems": true,
              "items": { "enum": ["homepage", "pages"] },
              "default": ["homepage", "pages"],
              "description": "homepage wirkt nur auf GitHub."
            },
            "timeoutMs": { "type": "integer", "minimum": 1000, "maximum": 60000, "default": 10000 },
            "maxRedirects": { "type": "integer", "minimum": 0, "maximum": 10, "default": 5 }
          } } } } ] },
        "rule20": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "runsToCheck": { "type": "integer", "minimum": 1, "maximum": 20, "default": 6 },
            "minSuccessRate": { "type": "integer", "minimum": 1, "maximum": 100, "default": 60 },
            "maxRunAgeDays": { "$ref": "#/$defs/posInt", "default": 90 }
          } } } } ] },
        "rule21": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "prsToCheck": { "type": "integer", "minimum": 1, "maximum": 30, "default": 5 },
            "days": { "$ref": "#/$defs/posInt", "default": 180 },
            "minPassedPercentage": { "type": "integer", "minimum": 1, "maximum": 100, "default": 60 },
            "onNoPullRequests": { "enum": ["pass", "fail"], "default": "fail" }
          } } } } ] },
        "rule22": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 0 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "checks": {
              "type": "array", "minItems": 1, "uniqueItems": true,
              "items": { "enum": ["dependencyAlerts", "secretScanning"] },
              "default": ["dependencyAlerts", "secretScanning"]
            },
            "mode": { "enum": ["any", "all"], "default": "any" }
          } } } } ] },
        "rule23": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 0 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "min": { "$ref": "#/$defs/posInt", "default": 1 },
            "includeClosed": { "type": "boolean", "default": false, "description": "Nur GitHub." }
          } } } } ] },
        "rule24": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 3 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "min_health_percentage": { "type": "integer", "minimum": 0, "maximum": 100, "default": 100 }
          } } } } ] },
        "rule25": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 3 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "minTemplates": { "$ref": "#/$defs/posInt", "default": 1 },
            "includeOrgDefaults": { "type": "boolean", "default": true, "description": "Nur GitHub." }
          } } } } ] },
        "rule26": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 3 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "olderThanMonths": { "$ref": "#/$defs/posInt", "default": 18 },
            "activityDays": { "$ref": "#/$defs/posInt", "default": 180 },
            "minHandledPercentage": { "type": "integer", "minimum": 1, "maximum": 100, "default": 50 },
            "onNoOldIssues": { "enum": ["pass", "fail"], "default": "pass" }
          } } } } ] },
        "rule27": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 0 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "sources": { "$ref": "#/$defs/vulnSources" },
            "maxCritical": { "$ref": "#/$defs/nonNegInt", "default": 0 }
          } } } } ] },
        "rule28": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 0 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "sources": { "$ref": "#/$defs/vulnSources" },
            "maxHigh": { "$ref": "#/$defs/nonNegInt", "default": 3 }
          } } } } ] },
        "rule29": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 1 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "min": { "$ref": "#/$defs/posInt", "default": 2 },
            "activityDays": { "$ref": "#/$defs/posInt", "default": 180 },
            "excludeBots": { "type": "boolean", "default": true }
          } } } } ] },
        "rule30": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "minScore": { "type": "number", "minimum": 0, "maximum": 10, "default": 5 },
            "onNoScore": { "enum": ["fail", "skip"], "default": "skip" }
          } } } } ] },
        "rule31": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "windowDays": { "$ref": "#/$defs/posInt", "default": 365 },
            "minReleases": { "$ref": "#/$defs/posInt", "default": 2 },
            "includePrereleases": { "type": "boolean", "default": false, "description": "Nur GitHub." },
            "includeNpmVersions": { "type": "boolean", "default": true, "description": "Mit npmPackage zählen auch die auf npm veröffentlichten Versionen; die größere Anzahl entscheidet." }
          } } } } ] },
        "rule32": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "issuesToCheck": { "type": "integer", "minimum": 1, "maximum": 50, "default": 20 },
            "days": { "$ref": "#/$defs/posInt", "default": 365 },
            "graceDays": { "$ref": "#/$defs/nonNegInt", "default": 7 },
            "responseDays": { "$ref": "#/$defs/posInt", "default": 7 },
            "minRespondedPercentage": { "type": "integer", "minimum": 1, "maximum": 100, "default": 70 },
            "onNoIssues": { "enum": ["pass", "fail"], "default": "pass" },
            "excludeTeam": { "type": "boolean", "default": true, "description": "Issues, die das Team (OWNER, MEMBER, COLLABORATOR bzw. Developer+) oder Bots eröffnet haben, nicht werten." }
          } } } } ] },
        "rule33": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "ecosystem": { "enum": ["npm"], "default": "npm" },
            "minCurrentPercentage": { "type": "integer", "minimum": 1, "maximum": 100, "default": 80 },
            "maxDependencies": { "type": "integer", "minimum": 1, "maximum": 500, "default": 100 },
            "includeDevDependencies": { "type": "boolean", "default": false },
            "onMissingPackage": { "enum": ["fail", "skip"], "default": "skip" }
          } } } } ] },
        "rule34": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 3 }, "config": { "$ref": "#/$defs/communityFile" } } } ] },
        "rule35": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": { "$ref": "#/$defs/communityFile" } } } ] },
        "rule36": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 3 }, "config": { "type": "object", "additionalProperties": false } } } ] },
        "rule37": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 3 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "days": { "$ref": "#/$defs/posInt", "default": 365 },
            "minClosedPercentage": { "type": "integer", "minimum": 1, "maximum": 100, "default": 60 },
            "onNoIssues": { "enum": ["pass", "fail"], "default": "pass" }
          } } } } ] },
        "rule38": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "last_commit_days": { "$ref": "#/$defs/posInt", "default": 90 },
            "excludeBots": { "type": "boolean", "default": false }
          } } } } ] },
        "rule39": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 1 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "checks": {
              "type": "array", "minItems": 1, "uniqueItems": true,
              "items": { "enum": ["dependencyUpdates", "codeScanning"] },
              "default": ["dependencyUpdates", "codeScanning"]
            },
            "mode": { "enum": ["any", "all"], "default": "any" }
          } } } } ] },
        "rule40": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 1 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": { "minLength": { "$ref": "#/$defs/nonNegInt", "default": 10 } } } } } ] },
        "rule41": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 1 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "acceptLicenseFiles": { "type": "boolean", "default": true },
            "filenames": { "type": "array", "minItems": 1, "uniqueItems": true, "items": { "type": "string", "minLength": 1, "pattern": "^[^/\\\\]+$" }, "default": ["LICENSE", "LICENSE.md", "LICENSE.txt", "COPYING"] }
          } } } } ] },
        "rule42": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 3 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "acceptReleaseNotes": { "type": "boolean", "default": true },
            "searchPaths": { "type": "array", "minItems": 1, "uniqueItems": true, "items": { "type": "string" }, "default": ["", "docs"] },
            "filenames": { "type": "array", "minItems": 1, "uniqueItems": true, "items": { "type": "string", "minLength": 1, "pattern": "^[^/\\\\]+$" }, "default": ["CHANGELOG.md", "CHANGES.md", "HISTORY.md"] }
          } } } } ] },
        "rule43": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "maxAgeDays": { "$ref": "#/$defs/posInt", "default": 730 },
            "onMissingPackage": { "enum": ["skip", "fail"], "default": "skip" }
          } } } } ] },
        "rule44": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "maxTopSharePercentage": { "type": "integer", "minimum": 1, "maximum": 100, "default": 80 },
            "excludeBots": { "type": "boolean", "default": true }
          } } } } ] },
        "rule45": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": { "type": "object", "additionalProperties": false } } } ] },
        "rule46": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": { "type": "object", "additionalProperties": false } } } ] },
        "rule47": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "docsPaths": { "type": "array", "minItems": 1, "uniqueItems": true, "items": { "type": "string", "minLength": 1 }, "default": ["docs", "doc", "documentation"] },
            "acceptWebsite": { "type": "boolean", "default": true },
            "guidanceReadmeMinLength": { "$ref": "#/$defs/nonNegInt", "default": 2000, "description": "0: README zählt nicht." }
          } } } } ] },
        "rule48": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "onMissingPackage": { "enum": ["skip", "fail"], "default": "skip" }
          } } } } ] },
        "rule49": { "allOf": [ { "$ref": "#/$defs/ruleBase" }, { "properties": { "prio": { "default": 2 }, "config": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "days": { "$ref": "#/$defs/posInt", "default": 365 },
            "min": { "type": "integer", "minimum": 1, "maximum": 100, "default": 5, "description": "Mindestzahl gemergter PRs/MRs im Zeitraum; höchstens 100, weil nur die 100 zuletzt aktualisierten gelesen werden." },
            "excludeBots": { "type": "boolean", "default": true }
          } } } } ] }
      }
    },
    "pluginRules": {
      "type": "array",
      "uniqueItems": true,
      "items": { "type": "string", "minLength": 1 },
      "description": "Module paths of user-provided rules (ADR-003)."
    },
    "scoring": {
      "type": "object",
      "additionalProperties": false,
      "description": "Tolerances of the built-in variant (ADR-008).",
      "properties": {
        "infoTolerance": { "type": "integer", "minimum": 0, "maximum": 20, "default": 0, "description": "Informative rules allowed to fail for status green." },
        "optionalTolerance": { "type": "integer", "minimum": 0, "maximum": 20, "default": 0, "description": "Optional rules allowed to fail for status green or blue." }
      }
    },
    "retention": {
      "type": "object",
      "additionalProperties": false,
      "required": ["maxRunsPerProject"],
      "properties": {
        "maxRunsPerProject": { "type": "integer", "minimum": 1, "description": "Keep at most this many runs per project; older run files are deleted after a new run. Default: keep all." }
      }
    }
  },
  "$defs": {
    "nonNegInt": { "type": "integer", "minimum": 0 },
    "posInt": { "type": "integer", "minimum": 1 },
    "globList": { "type": "array", "uniqueItems": true, "items": { "type": "string", "minLength": 1 } },
    "ruleBase": {
      "type": "object",
      "additionalProperties": false,
      "required": ["enabled", "prio", "title", "description", "config"],
      "properties": {
        "enabled": { "type": "boolean", "description": "false: Regel wird nicht ausgeführt und zählt nicht zum Gesamtstatus." },
        "projectTypes": { "type": "array", "minItems": 1, "uniqueItems": true, "items": { "enum": ["component", "tooling", "guidance"] }, "description": "Projekttypen, für die die Regel gilt. Ohne Angabe: alle Typen." },
        "platforms": {
          "type": "array", "minItems": 1, "uniqueItems": true,
          "items": { "enum": ["github", "gitlab"] },
          "default": ["github", "gitlab"],
          "description": "Plattformen, auf denen die Regel laufen soll (Schnittmenge mit der Plattformunterstützung der Regel)."
        },
        "prio": { "enum": [0, 1, 2, 3], "description": "0 bedingt: nur aktiv, wenn die Voraussetzung aus Abschnitt 5 erfüllt ist, kein Einfluss auf den Gesamtstatus. 1 kritisch (rot), 2 Warnung (gelb), 3 Information (blau)." },
        "url": { "type": "string" },
        "complexity": { "enum": ["low", "medium", "high"], "description": "Allgemeiner Aufwand, eine nicht bestandene Regel zu erfüllen, unabhängig vom Projekt (Abschnitt 2.1). Ohne Angabe: nicht eingeschätzt." },
        "title": { "type": "string", "minLength": 1 },
        "description": { "type": "string", "minLength": 1 },
        "config": { "type": "object" }
      }
    },
    "minOnly": {
      "type": "object", "additionalProperties": false, "required": ["min"],
      "properties": { "min": { "$ref": "#/$defs/nonNegInt" } }
    },
    "fileCheck": {
      "type": "object", "additionalProperties": false, "required": ["filename"],
      "properties": {
        "filename": { "type": "string", "minLength": 1, "pattern": "^[^/\\\\]+$" },
        "searchPaths": {
          "type": "array", "minItems": 1, "uniqueItems": true,
          "items": { "type": "string" },
          "default": ["", ".github", ".gitlab", "docs"]
        },
        "requireNonEmpty": { "type": "boolean", "default": true }
      }
    },
    "communityFile": {
      "type": "object", "additionalProperties": false, "required": ["filename"],
      "properties": {
        "filename": { "type": "string", "minLength": 1, "pattern": "^[^/\\\\]+$" },
        "searchPaths": {
          "type": "array", "minItems": 1, "uniqueItems": true,
          "items": { "type": "string" },
          "default": ["", ".github", ".gitlab", "docs"]
        },
        "requireNonEmpty": { "type": "boolean", "default": true },
        "includeOrgDefaults": { "type": "boolean", "default": true, "description": "Nur GitHub." }
      }
    },
    "vulnSources": {
      "type": "array", "minItems": 1, "uniqueItems": true,
      "items": { "enum": ["osv", "alerts"] },
      "default": ["osv", "alerts"],
      "description": "osv: Schwachstellen des neuesten Release-Pakets (OSV). alerts: offene Alerts des Repos (GitHub Dependabot, GitLab Ultimate)."
    }
  }
}
```

## 4. JSON-Schema für `repos.json`

Jedes Repo braucht einen Projekttyp (`type`). Er richtet sich nach der Frage, ob Code des Projekts in dem landet, was ausgeliefert wird: `component` (ja, zum Beispiel Bibliotheken und Plug-ins), `tooling` (nein, aber zum Entwickeln, Bauen oder Betreiben genutzt, zum Beispiel Compiler, Linter, Generatoren) oder `guidance` (weder noch, zum Beispiel Technologie-Radar oder Richtlinien wie Clean Code). Der Typ entscheidet zusammen mit `config.rules.ruleN.projectTypes`, welche Regeln laufen.

`repos.json` ist der zweite Schalter für Regeln: `disabledRules` schaltet Regeln pro Repo ab, `default` überschreibt Ergebnisse nachträglich, und `npmPackage` liefert den Paketnamen für rule17. `platform` und `baseUrl` legen fest, ob ein Repo auf GitHub oder GitLab liegt. Bei GitLab darf `owner` Untergruppen enthalten (`group/subgroup`). Optionale `tags` (höchstens 10 je Repo, je bis 40 Zeichen) gruppieren Repos, zum Beispiel nach Entwicklungsprojekt oder Abteilung; sie beeinflussen keine Regel.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "Repo health check: repos.json",
  "type": "object",
  "required": ["repos"],
  "additionalProperties": false,
  "properties": {
    "$schema": { "type": "string" },
    "repos": { "type": "array", "minItems": 1, "items": { "$ref": "#/$defs/repo" } }
  },
  "$defs": {
    "ruleId": {
      "enum": ["rule1","rule2","rule3","rule4","rule5","rule6","rule7","rule8","rule9","rule10","rule11","rule12","rule13","rule14","rule15","rule16","rule17","rule18","rule19","rule20","rule21","rule22","rule23","rule24","rule25","rule26","rule27","rule28","rule29","rule30","rule31","rule32","rule33","rule34","rule35","rule36","rule37","rule38","rule39","rule40","rule41","rule42","rule43","rule44","rule45","rule46","rule47","rule48","rule49"]
    },
    "repo": {
      "type": "object",
      "additionalProperties": false,
      "required": ["name", "type", "owner", "repo"],
      "properties": {
        "name": { "type": "string", "minLength": 1 },
        "type": { "enum": ["component", "tooling", "guidance"], "description": "Verwendung des Projekts: component = Teil dessen, was ausgeliefert wird; tooling = zum Entwickeln, Bauen oder Betreiben genutzt, nicht ausgeliefert; guidance = Governance, Richtlinien, Audit." },
        "platform": { "enum": ["github", "gitlab"], "default": "github" },
        "baseUrl": { "type": "string", "pattern": "^https://[^\\s/]+(/\\S*)?$", "description": "Web-URL der Instanz (nur https). Standard: https://github.com bzw. https://gitlab.com." },
        "owner": { "type": "string", "minLength": 1 },
        "repo": { "type": "string", "pattern": "^[A-Za-z0-9._-]+$" },
        "npmPackage": { "type": "string", "pattern": "^(@[a-z0-9-~][a-z0-9-._~]*/)?[a-z0-9-~][a-z0-9-._~]*$" },
        "disabledRules": { "type": "array", "uniqueItems": true, "items": { "$ref": "#/$defs/ruleId" } },
        "default": {
          "type": "object",
          "propertyNames": { "$ref": "#/$defs/ruleId" },
          "additionalProperties": {
            "type": "object", "additionalProperties": false, "required": ["result"],
            "properties": { "result": { "type": "boolean" } }
          }
        },
        "tags": {
          "type": "array", "maxItems": 10, "uniqueItems": true,
          "items": { "type": "string", "pattern": "^[\\p{L}\\p{N}][\\p{L}\\p{N} ._&+-]{0,39}$" },
          "description": "Optionale Tags, z. B. Entwicklungsprojekt oder Abteilung (ADR-008). Projekte mit gleichem Tag werden gemeinsam mit einem Gesamtstatus gezeigt."
        }
      },
      "if": { "required": ["platform"], "properties": { "platform": { "const": "gitlab" } } },
      "then": { "properties": { "owner": { "pattern": "^[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)*$" } } },
      "else": { "properties": { "owner": { "pattern": "^[A-Za-z0-9][A-Za-z0-9-]*$" } } }
    }
  }
}
```

## 5. Regeln mit Prio 0 (Voraussetzungen)

Prio 0 kennzeichnet bedingte Regeln. Sie lassen sich nur prüfen, wenn der Token Eigentümer- bzw. Admin-Rechte hat oder die Plattform eine bestimmte Stufe bietet. Verhalten:

- Die Voraussetzung wird vor der Ausführung geprüft. Ist sie nicht erfüllt, wird die Regel für dieses Repo übersprungen: kein Eintrag in den Ergebnissen, kein `error`, kein Einfluss auf den Gesamtstatus.
- Ist sie erfüllt, läuft die Regel normal. Das Ergebnis wird ausgewiesen, fließt aber nicht in den Gesamtstatus ein, weil Prio 0 keine Ampelfarbe hat.
- Die Spalte „Prio ohne Bedingung" nennt die Prio, die die Regel ohne Voraussetzung hätte. Setzt man `prio` in der Config auf diesen Wert, zählt die Regel wieder im Gesamtstatus.

| Regel | Prio ohne Bedingung | Voraussetzung GitHub | Voraussetzung GitLab | Prüfung der Voraussetzung |
| ------- | --------------------- | ---------------------- | ---------------------- | --------------------------- |
| rule22 Security alerts active | 1 | Token mit Admin-Recht auf das Repo, denn Dependabot-Alerts und `security_and_analysis` sind sonst nicht lesbar. | Keine technische Voraussetzung, geprüft werden nur Dateien (CI-Templates). Dependency Scanning wirkt nur in der Stufe Ultimate. | GH: `permissions.admin === true` im Repo-Objekt. |
| rule27 No critical vulnerabilities | 1 | Quelle `alerts`: Token mit Zugriff auf Dependabot-Alerts (Admin oder Security Manager). Quelle `osv`: `npmPackage` ist gesetzt. | Quelle `alerts`: Stufe Ultimate (Vulnerability Report) und Rolle Developer oder höher. Quelle `osv`: `npmPackage` ist gesetzt. | Mindestens eine Quelle aus `sources` ist verfügbar. Probe `alerts` (GH): `GET /repos/{owner}/{repo}/dependabot/alerts?per_page=1` liefert 200. Probe `alerts` (GL): die GraphQL-Abfrage `vulnerabilitySeveritiesCount` liefert einen Wert statt `null` oder eines Fehlers. |
| rule28 High vulnerabilities | 2 | Wie rule27. | Wie rule27. | Wie rule27 (die Daten werden gemeinsam abgerufen). |

**Prio 0 ohne Voraussetzung:** die Standardkonfiguration setzt rule23 (Project board assigned) auf Prio 0. Projekt-Boards sind oft privat oder werden außerhalb des Repos geführt, deshalb sagt ein fehlendes Board wenig über das Projekt. Die Regel hat keine Voraussetzung und läuft deshalb immer. Ihr Ergebnis wird ausgewiesen, fließt aber nicht in den Gesamtstatus ein. Mit `prio` 3 zählt sie im Gesamtstatus.

Geprüft, aber kein Prio 0, weil nur eine Teilprüfung oder Option Rechte braucht:

- **rule14:** die Kernprüfung geht ohne Admin über `protected` im Branch-Objekt. Nur die Härtungsoptionen (`minRequiredApprovals`, `disallowForcePushes`, `disallowDeletions`) brauchen Admin (GH) bzw. Maintainer (GL). Ohne Rechte meldet eine gesetzte Option „nicht ermittelbar".
- **rule19:** auf GL kann der Pages-Abruf die Rolle Maintainer erfordern, auf GH nicht.
- **rule23:** auf GH braucht der Token den Scope `read:project`, aber keine Eigentümerrechte.
- **rule32:** auf GL ist die Mitgliederliste nicht immer lesbar, dann „nicht ermittelbar".

Alle übrigen Regeln sind mit einem normalen Lesetoken auf öffentliche Repos in der Free-Stufe prüfbar. Die öffentlich prüfbaren Checks von rule22 (Abhängigkeits-Updates, Code-Scanning) sind als rule39 mit Prio 1 ausgelagert.
