import 'server-only';

interface GoogleOAuthTokenResponse {
  access_token?: string;
  expires_in?: number;
  token_type?: string;
  error?: string;
  error_description?: string;
}

interface GoogleCalendarApiError {
  error?: {
    code?: number;
    message?: string;
  };
}

interface GoogleCalendarEventResponse {
  id?: string;
  htmlLink?: string;
  status?: string;
}

export interface GoogleCalendarAttendee {
  email: string;
  displayName?: string;
}

export interface SyncGoogleCalendarEventInput {
  eventId?: string;
  summary: string;
  description: string;
  location?: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  attendees: GoogleCalendarAttendee[];
  cancelled?: boolean;
}

export interface SyncGoogleCalendarEventResult {
  eventId?: string;
  htmlLink?: string;
  cancelled: boolean;
}

interface GoogleCalendarConfig {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  calendarId: string;
}

function getGoogleCalendarConfig(): GoogleCalendarConfig | null {
  const clientId = process.env.GOOGLE_CALENDAR_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GOOGLE_CALENDAR_CLIENT_SECRET?.trim() || '';
  const refreshToken = process.env.GOOGLE_CALENDAR_REFRESH_TOKEN?.trim() || '';
  const calendarId = process.env.GOOGLE_CALENDAR_ID?.trim() || 'primary';

  if (!clientId || !clientSecret || !refreshToken) {
    return null;
  }

  return {
    clientId,
    clientSecret,
    refreshToken,
    calendarId,
  };
}

export function isGoogleCalendarConfigured(): boolean {
  return getGoogleCalendarConfig() !== null;
}

function getRequiredGoogleCalendarConfig(): GoogleCalendarConfig {
  const config = getGoogleCalendarConfig();

  if (!config) {
    throw new Error(
      'Konfigurasi Google Calendar belum lengkap. Pastikan GOOGLE_CALENDAR_CLIENT_ID, GOOGLE_CALENDAR_CLIENT_SECRET, dan GOOGLE_CALENDAR_REFRESH_TOKEN sudah diisi di .env.',
    );
  }

  return config;
}

async function getGoogleCalendarAccessToken(config: GoogleCalendarConfig): Promise<string> {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: config.refreshToken,
      grant_type: 'refresh_token',
    }),
    cache: 'no-store',
  });

  const data = await response.json().catch(() => ({})) as GoogleOAuthTokenResponse;

  if (!response.ok || !data.access_token) {
    const detail = data.error_description || data.error || `HTTP ${response.status}`;
    if (data.error === 'invalid_grant') {
      throw new Error(
        `Refresh token Google Calendar tidak valid atau sudah kedaluwarsa (${detail}). Silakan generate ulang refresh token.`,
      );
    }

    throw new Error(`Gagal mendapatkan access token Google Calendar: ${detail}`);
  }

  return data.access_token;
}

async function parseGoogleCalendarError(response: Response, fallback: string): Promise<string> {
  const data = await response.json().catch(() => ({})) as GoogleCalendarApiError;
  return data.error?.message || `${fallback} (HTTP ${response.status})`;
}

function buildCalendarEventPath(calendarId: string, eventId?: string): string {
  const basePath = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;
  return eventId ? `${basePath}/${encodeURIComponent(eventId)}` : basePath;
}

/**
 * Creates, updates, or deletes a Google Calendar event and notifies attendees via email.
 */
export async function syncGoogleCalendarEvent(
  input: SyncGoogleCalendarEventInput,
): Promise<SyncGoogleCalendarEventResult> {
  const config = getRequiredGoogleCalendarConfig();
  const accessToken = await getGoogleCalendarAccessToken(config);
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };

  if (input.cancelled) {
    if (!input.eventId) {
      return {
        eventId: undefined,
        htmlLink: undefined,
        cancelled: true,
      };
    }

    const deleteUrl = `${buildCalendarEventPath(config.calendarId, input.eventId)}?sendUpdates=all`;
    const deleteResponse = await fetch(deleteUrl, {
      method: 'DELETE',
      headers: { Authorization: headers.Authorization },
      cache: 'no-store',
    });

    if (!deleteResponse.ok && deleteResponse.status !== 404 && deleteResponse.status !== 410) {
      throw new Error(await parseGoogleCalendarError(deleteResponse, 'Gagal membatalkan event Google Calendar'));
    }

    return {
      eventId: undefined,
      htmlLink: undefined,
      cancelled: true,
    };
  }

  const payload = {
    summary: input.summary,
    description: input.description,
    ...(input.location ? { location: input.location } : {}),
    start: {
      dateTime: input.startsAt,
      timeZone: input.timeZone,
    },
    end: {
      dateTime: input.endsAt,
      timeZone: input.timeZone,
    },
    attendees: input.attendees.map((attendee) => ({
      email: attendee.email,
      ...(attendee.displayName ? { displayName: attendee.displayName } : {}),
    })),
    reminders: {
      useDefault: true,
    },
  };

  if (input.eventId) {
    const patchUrl = `${buildCalendarEventPath(config.calendarId, input.eventId)}?sendUpdates=all`;
    const patchResponse = await fetch(patchUrl, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(payload),
      cache: 'no-store',
    });

    if (patchResponse.ok) {
      const updated = await patchResponse.json() as GoogleCalendarEventResponse;
      return {
        eventId: updated.id || input.eventId,
        htmlLink: updated.htmlLink,
        cancelled: false,
      };
    }

    if (patchResponse.status !== 404 && patchResponse.status !== 410) {
      throw new Error(await parseGoogleCalendarError(patchResponse, 'Gagal memperbarui event Google Calendar'));
    }
  }

  const createUrl = `${buildCalendarEventPath(config.calendarId)}?sendUpdates=all`;
  const createResponse = await fetch(createUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    cache: 'no-store',
  });

  if (!createResponse.ok) {
    throw new Error(await parseGoogleCalendarError(createResponse, 'Gagal membuat event Google Calendar'));
  }

  const created = await createResponse.json() as GoogleCalendarEventResponse;
  if (!created.id) {
    throw new Error('Google Calendar API tidak mengembalikan ID event.');
  }

  return {
    eventId: created.id,
    htmlLink: created.htmlLink,
    cancelled: false,
  };
}
