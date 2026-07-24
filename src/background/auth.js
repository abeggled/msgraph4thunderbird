// auth.js
// OAuth2 Device Authorization Grant gegen die Microsoft Identity Platform (v2.0).
// Der Device-Code-Flow braucht KEINE Redirect-URI – deshalb funktioniert eine
// einzige eingebackene client_id für alle Nutzer gleich (auf Firefox/Thunderbird
// ist die launchWebAuthFlow-Redirect-URI pro Installation zufällig und damit für
// eine verteilte App unbrauchbar). Public Client, kein Client-Secret.

const STORAGE_KEY = "msgraph4tb.tokens";

// --- Eingebackene Standard-Werte -------------------------------------------
// Diese client_id gehört zu EINER einmalig registrierten Multi-Tenant-App
// (Public Client mit aktivierten "public client flows", ohne Client-Secret).
// Dadurch muss weder der Entwickler noch ein Endnutzer selbst etwas in
// Azure/Entra anlegen – man meldet sich einfach mit dem normalen
// Microsoft-Konto an.
//
// Tenant "common" erlaubt Geschäfts-/Schul- UND persönliche Microsoft-Konten.
// Wer eine eigene App-Registrierung nutzen will, kann Tenant/Client auf der
// Optionsseite überschreiben.
// Public (nicht-geheime) Application-ID der Multi-Tenant-Registrierung.
// Darf öffentlich im Repo stehen – sie ist kein Secret.
const DEFAULT_CLIENT_ID = "b60b290e-3c5c-4563-8c5b-e5dcf5d7d94b";
const DEFAULT_TENANT = "common";
const DEFAULT_SCOPES =
  "openid profile offline_access User.Read Calendars.Read";

/**
 * Liefert die effektive Konfiguration: eingebackene Defaults, optional
 * überschrieben durch Werte, die der Nutzer auf der Options-Seite hinterlegt.
 */
async function getConfig() {
  const { config } = await browser.storage.local.get("config");
  const clientId = (config && config.clientId) || DEFAULT_CLIENT_ID;
  const tenantId = (config && config.tenantId) || DEFAULT_TENANT;
  const scopes = (config && config.scopes) || DEFAULT_SCOPES;

  if (!clientId) {
    throw new Error(
      "Keine Client ID vorhanden. Es ist noch keine Standard-client_id " +
        "eingebacken – trage eine eigene auf der Optionsseite ein oder ergänze " +
        "DEFAULT_CLIENT_ID in auth.js."
    );
  }

  return { tenantId, clientId, scopes };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Startet den Login per Device-Code-Flow.
 *
 * 1. Fordert beim /devicecode-Endpunkt einen User-Code + Verifikations-URL an.
 * 2. Meldet diese über den Callback `onDeviceCode` an die UI (Optionsseite),
 *    damit der Nutzer sie auf microsoft.com/devicelogin eingeben kann.
 * 3. Pollt den Token-Endpunkt, bis der Nutzer bestätigt hat.
 *
 * @param {(info: {user_code: string, verification_uri: string,
 *   message: string, expires_in: number}) => void} [onDeviceCode]
 */
async function login(onDeviceCode) {
  const { tenantId, clientId, scopes } = await getConfig();

  const dc = await requestDeviceCode(tenantId, clientId, scopes);
  if (typeof onDeviceCode === "function") {
    onDeviceCode({
      user_code: dc.user_code,
      verification_uri: dc.verification_uri,
      message: dc.message,
      expires_in: dc.expires_in,
    });
  }

  const tokens = await pollForToken(tenantId, clientId, dc);
  await storeTokens(tokens);
  return tokens;
}

async function requestDeviceCode(tenantId, clientId, scopes) {
  const body = new URLSearchParams({ client_id: clientId, scope: scopes });
  const response = await fetch(
    `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/devicecode`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    }
  );

  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      `Device-Code-Anforderung fehlgeschlagen: ${data.error} - ${data.error_description}`
    );
  }
  return data; // { device_code, user_code, verification_uri, expires_in, interval, message }
}

/**
 * Pollt den Token-Endpunkt gemäß RFC 8628, bis der Nutzer die Anmeldung
 * bestätigt (oder ablehnt / der Code abläuft).
 */
async function pollForToken(tenantId, clientId, dc) {
  let intervalMs = (dc.interval || 5) * 1000;
  const deadline = Date.now() + dc.expires_in * 1000;

  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:device_code",
    client_id: clientId,
    device_code: dc.device_code,
  });

  while (Date.now() < deadline) {
    await sleep(intervalMs);

    const response = await fetch(
      `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      }
    );
    const data = await response.json();

    if (response.ok) {
      return shapeTokens(data);
    }

    switch (data.error) {
      case "authorization_pending":
        break; // Nutzer hat noch nicht bestätigt – weiter warten.
      case "slow_down":
        intervalMs += 5000; // Server bittet um längeres Intervall.
        break;
      case "expired_token":
      case "code_expired":
        throw new Error(
          "Der Anmelde-Code ist abgelaufen – bitte erneut 'Verbinden'."
        );
      case "authorization_declined":
        throw new Error("Die Anmeldung wurde abgelehnt.");
      default:
        throw new Error(
          `Login fehlgeschlagen: ${data.error} - ${data.error_description}`
        );
    }
  }

  throw new Error("Zeitüberschreitung bei der Anmeldung – bitte erneut 'Verbinden'.");
}

async function refreshAccessToken() {
  const { tenantId, clientId, scopes } = await getConfig();
  const existing = await getStoredTokens();
  if (!existing || !existing.refresh_token) {
    throw new Error("Kein Refresh-Token vorhanden - bitte neu anmelden.");
  }

  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: "refresh_token",
    refresh_token: existing.refresh_token,
    scope: scopes,
  });

  const tokens = await requestToken(tenantId, body);
  await storeTokens(tokens);
  return tokens;
}

async function requestToken(tenantId, bodyParams) {
  const response = await fetch(
    `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: bodyParams.toString(),
    }
  );

  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      `Token-Endpunkt-Fehler: ${data.error} - ${data.error_description}`
    );
  }

  return shapeTokens(data);
}

function shapeTokens(data) {
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + (data.expires_in - 60) * 1000, // 60s Puffer
  };
}

async function storeTokens(tokens) {
  await browser.storage.local.set({ [STORAGE_KEY]: tokens });
}

async function getStoredTokens() {
  const data = await browser.storage.local.get(STORAGE_KEY);
  return data[STORAGE_KEY] || null;
}

/**
 * Liefert ein gültiges Access-Token - erneuert es bei Bedarf automatisch
 * über den Refresh-Token.
 */
async function getValidAccessToken() {
  const tokens = await getStoredTokens();
  if (!tokens) {
    throw new Error("Nicht angemeldet - bitte zuerst 'Verbinden' auf der Optionsseite ausführen.");
  }
  if (Date.now() < tokens.expires_at) {
    return tokens.access_token;
  }
  const refreshed = await refreshAccessToken();
  return refreshed.access_token;
}

async function logout() {
  await browser.storage.local.remove(STORAGE_KEY);
}

async function isLoggedIn() {
  const tokens = await getStoredTokens();
  return !!tokens;
}

export { login, logout, isLoggedIn, getValidAccessToken };
