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

**Für Endnutzer ist keine Azure-App-Registrierung nötig.** Das Add-on bringt
eine eingebaute, öffentliche `client_id` mit (Public Client, ohne Secret) und
nutzt Tenant `common`. Man klickt *Verbinden*, öffnet die angezeigte
`microsoft.com/devicelogin`-Seite, gibt den Code ein – fertig.

> **Warum Device-Code-Flow?** Auf Firefox/Thunderbird ist die Redirect-URI von
> `launchWebAuthFlow` pro Installation zufällig und lässt sich daher nicht
> zentral in Azure registrieren. Der Device-Code-Flow (RFC 8628) braucht gar
> keine Redirect-URI, wodurch eine einzige eingebackene `client_id` für alle
> Nutzer funktioniert.

Die App-Registrierung ist ein **einmaliger Entwickler-Schritt** (siehe unten),
dessen `client_id` fest ins Add-on eingebacken wird
([`src/background/auth.js`](src/background/auth.js), `DEFAULT_CLIENT_ID`).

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

### Einmalige App-Registrierung (nur Entwickler)

Dieser Schritt wird **einmal** durchgeführt; die resultierende `client_id`
wird eingebacken und gilt danach für alle Nutzer. Eine Redirect-URI wird
**nicht** benötigt.

1. **Registrieren:** [Entra Admin Center](https://entra.microsoft.com) →
   *App-Registrierungen* → *Neue Registrierung*:
   - **Unterstützte Kontotypen:** *Konten in einem beliebigen
     Organisationsverzeichnis und persönliche Microsoft-Konten* (entspricht
     Tenant `common`).
   - **Plattform / Redirect-URI:** leer lassen.
2. **Public Client aktivieren:** Registrierung → *Authentifizierung* → unten
   *Erweiterte Einstellungen* → **„Öffentliche Clientflows zulassen" = Ja**.
   (Ohne das lehnt Azure den Device-Code-Flow mit `AADSTS7000218` ab.)
3. **API-Berechtigungen** (delegiert, *Microsoft Graph*): `openid`, `profile`,
   `offline_access`, `Calendars.Read` hinzufügen. Für persönliche Konten ist
   keine Admin-Zustimmung nötig; der Nutzer stimmt beim ersten Login zu.
4. **`client_id` eintragen:** Die *Anwendungs-(Client-)ID* der Registrierung
   als `DEFAULT_CLIENT_ID` in [`src/background/auth.js`](src/background/auth.js)
   setzen, `npm run build`, neu laden.
5. **Testen:** *Verbinden* klicken, den angezeigten Code auf
   `microsoft.com/devicelogin` eingeben, dann *Testen* – es sollten `/me` und
   die nächsten Kalendertermine erscheinen.

> Eigene Registrierung nutzen? Tenant/Client lassen sich pro Installation im
> Abschnitt *Erweitert* der Optionsseite überschreiben.

## Projektstruktur

Siehe [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Lizenz

MIT, siehe [`LICENSE`](LICENSE).
