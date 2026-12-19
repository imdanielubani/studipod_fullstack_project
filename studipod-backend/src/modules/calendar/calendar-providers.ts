import { Injectable } from '@nestjs/common';
import type { CalendarProviderName } from './calendar.constants';
import type { CalendarProviderClient } from './providers/calendar-provider';
import { GoogleCalendarClient } from './providers/google-calendar.client';
import { MicrosoftCalendarClient } from './providers/microsoft-calendar.client';

/** The client for each provider. */
@Injectable()
export class CalendarProviders {
  private readonly clients: Readonly<Record<CalendarProviderName, CalendarProviderClient>>;

  constructor(google: GoogleCalendarClient, microsoft: MicrosoftCalendarClient) {
    this.clients = { google, microsoft };
  }

  get(name: CalendarProviderName): CalendarProviderClient {
    return this.clients[name];
  }

  /** Set up on this server (its client ID and secret are configured). */
  isAvailable(name: CalendarProviderName): boolean {
    return this.clients[name].isConfigured();
  }
}
