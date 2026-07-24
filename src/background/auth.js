// auth.js
// OAuth2 Authorization Code Flow mit PKCE gegen die Microsoft Identity Platform (v2.0).
// Nutzt browser.identity.launchWebAuthFlow, damit kein Client Secret im Add-on
// gespeichert werden muss (Public Client / SPA-artiger Flow).

const STORAGE_KEY = "msgraph4tb.tokens";

// --- Eingebackene Standard-Werte -------------------------------------------
// Diese client_id gehört zu EINER einmalig registrierten Multi-Tenant-App
// (Public Client / SPA mit PKCE, ohne Client-Secret). Dadurch muss weder der
// Entwickler noch ein Endnutzer selbst etwas in Azure/Entra anlegen – man
// meldet sich einfach mit dem normalen Microsoft-Konto an.
//
// Tenant "common" erlaubt Geschäfts-/Schul- UND persönliche Microsoft-Konten.
// Wer eine eigene App-Registrierung nutzen will, kann Tenant/Client auf der
// Optionsseite überschreiben.
const DEFAULT_CLIENT_ID = ""; // TODO: nach einmaliger Registrierung eintragen
const DEFAULT_TENANT = "common";
const DEFAULT_SCOPES = "openid profile offline_access Calendars.Read";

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

function base64UrlEncode(buffer) {
  const bytes = new Uint8Array(buffer);
  let str = "";
  for (const b of bytes) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function generateCodeVerifier() {
  const array = new Uint8Array(64);
  crypto.getRandomValues(array);
  return base64UrlEncode(array.buffer);
}

async function generateCodeChallenge(verifier) {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return base64UrlEncode(digest);
}

/**
 * Startet den Login-Flow: öffnet das Microsoft-Login-Fenster über
 * browser.identity.launchWebAuthFlow und tauscht den Authorization Code
 * gegen ein Access-/Refresh-Token.
 */
async function login() {
  const { tenantId, clientId, scopes } = await getConfig();
  const redirectUri = browser.identity.getRedirectURL();

  const codeVerifier = generateCodeVerifier();
  const codeChallenge = await generateCodeChallenge(codeVerifier);
  const state = base64UrlEncode(crypto.getRandomValues(new Uint8Array(16)).buffer);

  const authUrl = new URL(
    `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/authorize`
  );
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_mode", "query");
  authUrl.searchParams.set("scope", scopes);
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");

  const responseUrl = await browser.identity.launchWebAuthFlow({
    url: authUrl.toString(),
    interactive: true,
  });

  const params = new URL(responseUrl).searchParams;
  if (params.get("state") !== state) {
    throw new Error("State-Parameter stimmt nicht überein (mögl. CSRF).");
  }
  if (params.has("error")) {
    throw new Error(
      `Login fehlgeschlagen: ${params.get("error")} - ${params.get(
        "error_description"
      )}`
    );
  }

  const code = params.get("code");
  const tokens = await exchangeCodeForToken({
    code,
    codeVerifier,
    redirectUri,
    tenantId,
    clientId,
    scopes,
  });

  await storeTokens(tokens);
  return tokens;
}

async function exchangeCodeForToken({
  code,
  codeVerifier,
  redirectUri,
  tenantId,
  clientId,
  scopes,
}) {
  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    code_verifier: codeVerifier,
    scope: scopes,
  });

  return requestToken(tenantId, body);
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
