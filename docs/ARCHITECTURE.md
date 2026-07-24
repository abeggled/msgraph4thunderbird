# Architektur

## Ziel

Thunderbird bindet Microsoft-365-/Exchange-Online-Konten nativ nur eingeschränkt
an (insbesondere bei modernem OAuth). `msgraph4thunderbird` ist ein
Thunderbird-Add-on (WebExtension), das stattdessen direkt gegen die
**Microsoft Graph API** spricht.

## Module

```
src/
├── manifest.json           WebExtension-Manifest (MV3)
├── background/
│   ├── background.js       Message-Router zwischen UI und Logik
│   ├── auth.js              OAuth2 Authorization Code + PKCE Flow
│   └── graphClient.js       Dünner fetch()-Wrapper um die Graph-REST-API
└── options/
    ├── options.html/.js/.css  Konfiguration (Tenant/Client ID) + Verbindungstest
```

## Auth-Flow (Phase 1)

1. Nutzer trägt Tenant ID + Client ID (aus einer selbst angelegten
   Azure-App-Registrierung) auf der Optionsseite ein.
2. `auth.js` erzeugt einen PKCE `code_verifier`/`code_challenge` und öffnet
   über `browser.identity.launchWebAuthFlow` das Microsoft-Login-Fenster.
3. Nach erfolgreichem Login liefert Microsoft einen Authorization Code an
   die von `browser.identity.getRedirectURL()` bereitgestellte Redirect-URI.
4. Der Code wird gegen den Token-Endpunkt getauscht (Access + Refresh Token).
5. Tokens werden in `browser.storage.local` abgelegt; `getValidAccessToken()`
   erneuert sie transparent per Refresh-Token, wenn sie abgelaufen sind.

Es wird **kein Client Secret** verwendet (Public-Client-Flow), damit keine
Geheimnisse im Add-on-Code liegen müssen.

## Aktueller Funktionsumfang (Phase 1)

- Login/Logout
- Lesender Zugriff auf `/me` und `/me/calendarview` (nächste Termine)

## Roadmap / nächste Ausbaustufen

| Phase | Umfang |
|-------|--------|
| 2 | Mail lesen (`/me/messages`), Anzeige in Thunderbird-Ordnerstruktur |
| 3 | Kontakte lesen/schreiben (`/me/contacts`) |
| 4 | Kalender schreiben (Termine anlegen/ändern), bidirektionaler Sync |
| 5 | Mail senden/verschieben, Delta-Sync (`/delta`-Endpunkte) statt Polling |

## Bekannte offene Punkte

- `browser.storage.local` ist nicht verschlüsselt - für produktiven Einsatz
  ggf. zusätzliche Verschlüsselung der Tokens in Betracht ziehen.
- Aktuell noch keine Thunderbird-`messenger`-API-Integration (z.B. eigener
  Mail-Ordner oder Adressbuch), nur der Graph-Zugriff selbst.
- Redirect-URI (`browser.identity.getRedirectURL()`) muss einmalig ermittelt
  und in der Azure-App-Registrierung als "Mobile and desktop applications"
  Redirect-URI eingetragen werden.
