import { randomUUID } from 'node:crypto';
import type { FastifyRequest } from 'fastify';

/** Client details recorded with security events. */
export interface RequestContext {
  readonly ipAddress: string | null;
  readonly userAgent: string | null;
  readonly requestId: string;
  /** "City, CC" from Cloudflare visitor-location headers, when present. */
  readonly location: string | null;
}

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,64}$/;
const MAX_USER_AGENT_LENGTH = 512;
const MAX_LOCATION_PART_LENGTH = 80;

function header(request: FastifyRequest, name: string): string | undefined {
  const value = request.headers[name];
  const first = Array.isArray(value) ? value[0] : value;
  const trimmed = first?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Fastify request-ID generator: reuses a well-formed client X-Request-Id so
 * dashboard and API logs correlate, otherwise generates a UUID.
 */
export function resolveRequestId(incomingHeader: string | string[] | undefined): string {
  const value = Array.isArray(incomingHeader) ? incomingHeader[0] : incomingHeader;
  return value !== undefined && REQUEST_ID_PATTERN.test(value) ? value : randomUUID();
}

/**
 * Cloudflare adds CF-IPCountry by default and CF-IPCity with the "Add visitor
 * location headers" managed transform. Without them the location is unknown.
 */
function locationFrom(request: FastifyRequest): string | null {
  const city = header(request, 'cf-ipcity')?.slice(0, MAX_LOCATION_PART_LENGTH);
  const country = header(request, 'cf-ipcountry')?.toUpperCase();
  const validCountry = country && /^[A-Z]{2}$/.test(country) && country !== 'XX' ? country : null;
  if (city && validCountry) return `${city}, ${validCountry}`;
  return validCountry ?? null;
}

export function requestContext(request: FastifyRequest): RequestContext {
  return {
    ipAddress: request.ip || null,
    userAgent: header(request, 'user-agent')?.slice(0, MAX_USER_AGENT_LENGTH) ?? null,
    requestId: request.id,
    location: locationFrom(request),
  };
}
