# Timer

[![Live](https://img.shields.io/badge/Live-App%20%C3%B6ffnen-0d9488?logo=githubpages&logoColor=white)](https://internauten.github.io/Timer/)
[![PWA](https://img.shields.io/badge/PWA-installierbar-5a0fc8?logo=pwa&logoColor=white)](https://web.dev/explore/progressive-web-apps)
[![Health](https://img.shields.io/website?url=https%3A%2F%2Finternauten.github.io%2FTimer%2F&label=Health&up_message=online&down_message=offline&up_color=brightgreen)](https://internauten.github.io/Timer/)
[![Sponsor](https://img.shields.io/badge/Sponsor-GitHub%20Sponsors-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/internauten)

Eine PWA mit ablaufendem Timer. Dauer, Pause und Anzahl Wiederholungen sind einstellbar.
Läuft unter Windows, iOS und Android, nach dem ersten Laden auch offline.
Kein Framework, kein Build-Schritt.

**App: <https://internauten.github.io/Timer/>**

## Funktionen

- Dauer in Stunden, Minuten und Sekunden, 1 bis 99 Wiederholungen
- Pause zwischen den Durchgängen bis 59:59 (0 = ohne Pause), keine nach dem letzten
- Ablaufender Ring (in der Pause blau), Anzeige von Durchgang und Gesamtrestzeit
- Start, Anhalten, Weiter, Zurücksetzen
- Titel je nach Zustand: «Start», «Übung», «Pause», «Ende»
- Die Oberfläche passt sich der Bildschirmhöhe an, alles ist ohne Scrollen sichtbar
- Signalton am Ende jedes Durchgangs, eigener Ton am Ende der Pause, längeres Signal am Schluss
- Vibration (nur Android), kurzes Aufleuchten des Bildschirms
- Bildschirm bleibt während des Laufs an (sofern das Gerät dies unterstützt)
- Einstellungen und laufender Timer überstehen ein Neuladen der App
- Hilfe-Knopf «?» oben rechts mit der Installationsanleitung

![Timer](./img/TimerKlein.gif)

## Verwenden

Die App unter <https://internauten.github.io/Timer/> öffnen. Zum Installieren:

| System  | Vorgehen |
|---------|----------|
| Windows | In Edge oder Chrome auf das Installationssymbol in der Adressleiste klicken |
| Android | In Chrome: Menü ⋮ → «App installieren» bzw. «Zum Startbildschirm hinzufügen» |
| iOS     | In Safari: Teilen → «Zum Home-Bildschirm» |

## Einschränkungen

Eine PWA darf im Hintergrund nicht beliebig weiterarbeiten:

- Die **Zeit** stimmt immer, auch nach Bildschirmsperre oder App-Wechsel.
- **Signaltöne** sind nur verlässlich, solange die App sichtbar ist. Am PC
  funktionieren sie in der Regel auch bei minimiertem Fenster. Auf dem Smartphone,
  vor allem unter iOS, können sie bei gesperrtem Bildschirm oder nach einem
  App-Wechsel ausbleiben.

## Entwicklung

Die folgenden Schritte brauchen nur, wer die App weiterentwickelt. Zum Benutzen
genügt die Adresse oben.

### Lokal starten (Windows)

Python muss im `PATH` sein.

```powershell
python -m http.server 8080 --bind 127.0.0.1
```

Dann <http://localhost:8080> öffnen. Das Öffnen von `index.html` per Doppelklick
reicht nicht, weil der Service Worker einen Webserver braucht.

### Debuggen in VS Code

Den Projektordner öffnen und <kbd>F5</kbd> drücken. VS Code startet den Webserver
und öffnet die App in Edge. Haltepunkte in `app.js` wirken direkt. Chrome lässt
sich in der Ansicht «Ausführen und Debuggen» wählen.

Der Webserver läuft nach dem Debuggen weiter. Beenden: Befehlspalette →
«Tasks: Aufgabe beenden».

### Veröffentlichen

Ein Push auf `main` veröffentlicht die App automatisch über GitHub Pages
(Workflow `.github/workflows/static.yml`). Das dauert etwa eine Minute.
Bei einem anderen Hoster muss die App über **HTTPS** erreichbar sein, ein
Unterverzeichnis ist möglich.

### Hinweise

Bei neuen Dateien die Liste `FILES` in `sw.js` ergänzen und die Versionsnummer in
`CACHE` erhöhen.
