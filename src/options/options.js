// options.js
// UI-Logik für die Optionsseite. Kommuniziert per runtime.sendMessage
// mit dem Background-Script (background.js), das die eigentliche
// Auth- und Graph-Logik enthält.

const tenantIdEl = document.getElementById("tenant-id");
const clientIdEl = document.getElementById("client-id");
const scopesEl = document.getElementById("scopes");
const saveBtn = document.getElementById("save-config");
const saveStatusEl = document.getElementById("save-status");

const loginStatusEl = document.getElementById("login-status");
const loginBtn = document.getElementById("login-btn");
const logoutBtn = document.getElementById("logout-btn");
const deviceCodeBox = document.getElementById("device-code-box");

const testBtn = document.getElementById("test-btn");
const testOutputEl = document.getElementById("test-output");

async function loadConfig() {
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

function hideDeviceCode() {
  deviceCodeBox.hidden = true;
  deviceCodeBox.replaceChildren();
}

/** Zeigt den Device-Code und die Verifikations-URL an (per DOM-API, kein HTML-Injection). */
function showDeviceCode(info) {
  deviceCodeBox.replaceChildren();

  const intro = document.createElement("p");
  intro.textContent = "So meldest du dich an:";

  const step = document.createElement("p");
  const linkLabel = document.createTextNode("1. Öffne ");
  const link = document.createElement("a");
  link.href = info.verification_uri;
  link.textContent = info.verification_uri;
  link.target = "_blank";
  link.rel = "noreferrer";
  step.append(linkLabel, link);

  const codeLabel = document.createElement("p");
  codeLabel.textContent = "2. Gib diesen Code ein:";

  const code = document.createElement("div");
  code.className = "device-code";
  code.textContent = info.user_code;

  deviceCodeBox.append(intro, step, codeLabel, code);
  deviceCodeBox.hidden = false;
}

async function doLogin() {
  loginStatusEl.textContent = "Anmelde-Code wird angefordert…";
  hideDeviceCode();

  const res = await browser.runtime.sendMessage({ type: "LOGIN" });
  if (!res.ok) {
    loginStatusEl.textContent = `Fehler: ${res.error}`;
    return;
  }
  hideDeviceCode();
  await refreshLoginStatus();
}

async function doLogout() {
  await browser.runtime.sendMessage({ type: "LOGOUT" });
  hideDeviceCode();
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

// Device-Code kommt asynchron vom Background, während doLogin() noch pollt.
browser.runtime.onMessage.addListener((message) => {
  if (message.type === "DEVICE_CODE") {
    loginStatusEl.textContent = "Warte auf Bestätigung…";
    showDeviceCode(message.deviceCode);
  }
});

saveBtn.addEventListener("click", saveConfig);
loginBtn.addEventListener("click", doLogin);
logoutBtn.addEventListener("click", doLogout);
testBtn.addEventListener("click", doTestFetch);

loadConfig();
refreshLoginStatus();
