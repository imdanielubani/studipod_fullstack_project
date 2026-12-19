import { Injectable } from '@nestjs/common';
import { CALENDAR_RULES } from './calendar.constants';

/**
 * The one place the calendar code reaches Google and Microsoft: `fetch` with a timeout. Tests
 * replace it with a fake provider, so no other code calls `fetch` directly.
 */
@Injectable()
export class CalendarHttp {
  request(url: string, init: RequestInit): Promise<Response> {
    return fetch(url, { ...init, signal: AbortSignal.timeout(CALENDAR_RULES.requestTimeoutMs) });
  }
}
