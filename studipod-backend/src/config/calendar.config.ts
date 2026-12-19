import { registerAs } from '@nestjs/config';
import { readString } from './config.helpers';

/**
 * Calendar connections (Settings › Connected accounts › Calendars). Every value is optional:
 * a provider without a client ID and secret is reported as not available and the API starts
 * as usual. Google falls back to the sign-in client (GOOGLE_CLIENT_ID and
 * GOOGLE_CLIENT_SECRET), which works once its consent screen has the Calendar scope and the
 * calendar callback is one of its redirect URIs. Tokens are encrypted with a key derived from
 * TWO_STEP_ENCRYPTION_KEY, so no new secret is needed for that.
 */
export const calendarConfig = registerAs('calendar', () => ({
  google: {
    clientId: readString('GOOGLE_CALENDAR_CLIENT_ID') || readString('GOOGLE_CLIENT_ID'),
    clientSecret: readString('GOOGLE_CALENDAR_CLIENT_SECRET') || readString('GOOGLE_CLIENT_SECRET'),
  },
  microsoft: {
    clientId: readString('MICROSOFT_CALENDAR_CLIENT_ID'),
    clientSecret: readString('MICROSOFT_CALENDAR_CLIENT_SECRET'),
    /** "common" lets both work or school and personal Microsoft accounts connect. */
    tenant: readString('MICROSOFT_CALENDAR_TENANT', 'common') || 'common',
  },
}));
