// background.js
// Zentraler Einstiegspunkt. Nimmt Nachrichten von der Optionsseite entgegen
// (Login, Logout, Testabruf) und delegiert an auth.js / graphClient.js.

import { login, logout, isLoggedIn } from "./auth.js";
import { getUpcomingEvents, getMe } from "./graphClient.js";

// Thunderbird hängt an cross-origin-fetches aus dem Add-on automatisch einen
// "Origin: moz-extension://<uuid>"-Header. Der Token-Endpunkt von Microsoft
// lehnt eine solche Anfrage mit AADSTS9002326 ab (Cross-Origin-Redemption nur
// für SPA-Clients). Da die moz-extension-UUID pro Installation zufällig ist,
// lässt sie sich nicht als SPA-Redirect registrieren. Wir entfernen den
// Origin-Header daher für Anfragen an den Login-Host – dann behandelt Azure
// die Anfrage als normale (Nicht-Browser-)Anfrage und der Device-Code-Flow
// funktioniert.
browser.webRequest.onBeforeSendHeaders.addListener(
  (details) => ({
    requestHeaders: details.requestHeaders.filter(
      (h) => h.name.toLowerCase() !== "origin"
    ),
  }),
  { urls: ["https://login.microsoftonline.com/*"] },
  ["blocking", "requestHeaders"]
);

browser.runtime.onMessage.addListener(async (message) => {
  switch (message.type) {
    case "LOGIN":
      return login((deviceCode) => {
        // Device-Code an die Optionsseite melden, damit sie ihn anzeigt.
        browser.runtime
          .sendMessage({ type: "DEVICE_CODE", deviceCode })
          .catch(() => {}); // Optionsseite evtl. geschlossen – ignorieren.
      })
        .then(() => ({ ok: true }))
        .catch((err) => ({ ok: false, error: err.message }));

    case "DEVICE_CODE":
      return; // Broadcast an die UI; im Background ignorieren.

    case "LOGOUT":
      return logout().then(() => ({ ok: true }));

    case "STATUS":
      return isLoggedIn().then((loggedIn) => ({ ok: true, loggedIn }));

    case "TEST_FETCH":
      return Promise.all([getMe(), getUpcomingEvents(5)])
        .then(([me, events]) => ({ ok: true, me, events }))
        .catch((err) => ({ ok: false, error: err.message }));

    default:
      return { ok: false, error: `Unbekannter Nachrichtentyp: ${message.type}` };
  }
});

console.log("msgraph4thunderbird: background script geladen.");
