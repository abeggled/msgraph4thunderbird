# msgraph4thunderbird

Thunderbird-Add-on, das Microsoft-365-Konten per **Microsoft Graph API**
anbindet - als Ergänzung zu Thunderbirds eingeschränkter nativer
OAuth-/Exchange-Unterstützung.

> **Status**: Frühes Grundgerüst (Phase 1). Aktuell: Login per OAuth2/PKCE
> und lesender Kalenderabruf als Funktionsnachweis. Siehe
> [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) für die Roadmap.

## Voraussetzungen

- Node.js ≥ 18
- Thunderbird ≥ 128 (Manifest V3)
- Eine Azure-App-Registrierung (Microsoft Entra ID) mit:
  - Typ: "Public client / native" bzw. "Mobile and desktop applications"
  - API-Berechtigungen (delegiert): `Calendars.Read`, `offline_access`,
    `openid`, `profile`
  - Redirect-URI: siehe unten (wird pro Installation ermittelt)

## Setup

```bash
npm install
npm run build      # baut nach dist/
npm run watch       # baut bei Änderungen automatisch neu
npm run package      # baut + erstellt eine .xpi in web-ext-artifacts/
```

### Add-on in Thunderbird laden (Entwicklung)

1. `about:debugging` → "Dieses Thunderbird" → "Temporäres Add-on laden…"
2. `dist/manifest.json` auswählen.

### Azure-App-Registrierung einrichten

1. Add-on einmal laden und die Optionsseite öffnen - dort wird die
   **Redirect-URI** (`browser.identity.getRedirectURL()`) angezeigt.
2. In Azure Portal → Entra ID → App-Registrierungen → neue Registrierung:
   - Redirect-URI (Typ "Mobile and desktop applications") = die oben
     angezeigte URI eintragen.
   - API-Berechtigungen wie oben ergänzen.
3. Tenant ID und Client ID aus der Registrierung in die Optionsseite des
   Add-ons eintragen, speichern, "Verbinden" klicken.
4. Mit "Testen" prüfen, ob `/me` und die nächsten Kalendertermine geladen
   werden.

## Projektstruktur

Siehe [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Lizenz

MIT, siehe [`LICENSE`](LICENSE).
