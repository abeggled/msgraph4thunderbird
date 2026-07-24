// options.js
// UI-Logik für die Optionsseite. Kommuniziert per runtime.sendMessage
// mit dem Background-Script (background.js), das die eigentliche
// Auth- und Graph-Logik enthält.

const redirectUriEl = document.getElementById("redirect-uri");
const tenantIdEl = document.getElementById("tenant-id");
const clientIdEl = document.getElementById("client-id");
const scopesEl = document.getElementById("scopes");
const saveBtn = document.getElementById("save-config");
const saveStatusEl = document.getElementById("save-status");
const copyRedirectBtn = document.getElementById("copy-redirect");

const loginStatusEl = document.getElementById("login-status");
const loginBtn = document.getElementById("login-btn");
const logoutBtn = document.getElementById("logout-btn");

const testBtn = document.getElementById("test-btn");
const testOutputEl = document.getElementById("test-output");

async function loadConfig() {
  redirectUriEl.textContent = browser.identity.getRedirectURL();

  const { config } = await browser.storage.local.get("config");
  if (config) {
    tenantIdEl.value = config.tenantId || "";
    clientIdEl.value = config.clientId || "";
    scopesEl.value = config.scopes || scopesEl.value;
  }
}

async function saveConfig() {
  const config = {
    tenantId: tenantIdEl.value.trim(),
    clientId: clientIdEl.value.trim(),
    scopes: scopesEl.value.trim(),
  };
  await browser.storage.local.set({ config });
  saveStatusEl.textContent = "Gespeichert ✓";
  setTimeout(() => (saveStatusEl.textContent = ""), 2000);
}

async function refreshLoginStatus() {
  const res = await browser.runtime.sendMessage({ type: "STATUS" });
  loginStatusEl.textContent = res.loggedIn ? "verbunden" : "nicht verbunden";
}

async function doLogin() {
  loginStatusEl.textContent = "Anmeldung läuft…";
  const res = await browser.runtime.sendMessage({ type: "LOGIN" });
  if (!res.ok) {
    loginStatusEl.textContent = `Fehler: ${res.error}`;
    return;
  }
  await refreshLoginStatus();
}

async function doLogout() {
  await browser.runtime.sendMessage({ type: "LOGOUT" });
  await refreshLoginStatus();
}

async function doTestFetch() {
  testOutputEl.textContent = "Lade…";
  const res = await browser.runtime.sendMessage({ type: "TEST_FETCH" });
  if (!res.ok) {
    testOutputEl.textContent = `Fehler: ${res.error}`;
    return;
  }
  testOutputEl.textContent = JSON.stringify(
    { angemeldet_als: res.me.displayName, termine: res.events },
    null,
    2
  );
}

async function copyRedirectUri() {
  await navigator.clipboard.writeText(redirectUriEl.textContent);
  const prev = copyRedirectBtn.textContent;
  copyRedirectBtn.textContent = "Kopiert ✓";
  setTimeout(() => (copyRedirectBtn.textContent = prev), 1500);
}

saveBtn.addEventListener("click", saveConfig);
copyRedirectBtn.addEventListener("click", copyRedirectUri);
loginBtn.addEventListener("click", doLogin);
logoutBtn.addEventListener("click", doLogout);
testBtn.addEventListener("click", doTestFetch);

loadConfig();
refreshLoginStatus();
