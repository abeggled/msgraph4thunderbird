// graphClient.js
// Dünner Wrapper um die Microsoft Graph REST-API. Holt sich bei jedem Aufruf
// ein gültiges Access-Token von auth.js (das bei Bedarf automatisch erneuert).

import { getValidAccessToken } from "./auth.js";

const GRAPH_BASE = "https://graph.microsoft.com/v1.0";

async function graphFetch(path, options = {}) {
  const accessToken = await getValidAccessToken();

  const response = await fetch(`${GRAPH_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Graph API Fehler (${response.status}): ${errorBody}`);
  }

  if (response.status === 204) return null;
  return response.json();
}

/**
 * Liefert die nächsten anstehenden Kalendertermine.
 * Phase 1 - nur lesend. Mail/Kontakte und Schreibzugriff folgen in
 * späteren Ausbaustufen (siehe docs/ARCHITECTURE.md).
 */
async function getUpcomingEvents(top = 10) {
  const now = new Date().toISOString();
  const params = new URLSearchParams({
    startDateTime: now,
    endDateTime: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    $top: String(top),
    $orderby: "start/dateTime",
  });

  const data = await graphFetch(`/me/calendarview?${params.toString()}`);
  return data.value.map((event) => ({
    subject: event.subject,
    start: event.start,
    end: event.end,
    organizer: event.organizer?.emailAddress?.name,
  }));
}

async function getMe() {
  return graphFetch("/me");
}

export { getUpcomingEvents, getMe };
