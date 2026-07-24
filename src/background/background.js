// background.js
// Zentraler Einstiegspunkt. Nimmt Nachrichten von der Optionsseite entgegen
// (Login, Logout, Testabruf) und delegiert an auth.js / graphClient.js.

import { login, logout, isLoggedIn } from "./auth.js";
import { getUpcomingEvents, getMe } from "./graphClient.js";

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
