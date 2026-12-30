# Notate

App für das Handy, um musikalische Ideen festzuhalten: Aufnahmen, Notenskizzen, Akkorde.
Alle Daten bleiben auf dem Gerät. Die Notenzeichen stammen aus Bravura (SIL Open Font License, siehe `licenses/`).

Zum Installieren auf Android:

1. <https://sus-attrax.github.io/notate/> in Chrome öffnen.
2. Menü (⋮) → „Zum Startbildschirm hinzufügen“ → „Installieren“.

## Entwicklung

```
npm install
npm run dev        # lokal starten
npm test           # Notenlogik, Datenmodell, Backup
npm run build && npm run test:e2e   # im Browser
```

Jeder Push auf `main` wird getestet und veröffentlicht.
