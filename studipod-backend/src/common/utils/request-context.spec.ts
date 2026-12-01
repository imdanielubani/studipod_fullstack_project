import type { FastifyRequest } from 'fastify';
import { requestContext, resolveRequestId } from './request-context';

function fakeRequest(
  headers: Record<string, string | string[]>,
  ip = '203.0.113.7',
): FastifyRequest {
  return { headers, ip, id: 'req-1' } as unknown as FastifyRequest;
}

describe('request context', () => {
  it('reuses a well-formed client request ID and replaces anything else', () => {
    expect(resolveRequestId('abc-123_DEF.4:5')).toBe('abc-123_DEF.4:5');
    expect(resolveRequestId(['first-id', 'second'])).toBe('first-id');
    expect(resolveRequestId('has spaces')).toMatch(/^[0-9a-f-]{36}$/);
    expect(resolveRequestId('x'.repeat(65))).toMatch(/^[0-9a-f-]{36}$/);
    expect(resolveRequestId(undefined)).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('builds the location from Cloudflare visitor headers', () => {
    const context = requestContext(
      fakeRequest({ 'cf-ipcity': 'Lagos', 'cf-ipcountry': 'ng', 'user-agent': 'Browser/1.0' }),
    );
    expect(context).toEqual({
      ipAddress: '203.0.113.7',
      userAgent: 'Browser/1.0',
      requestId: 'req-1',
      location: 'Lagos, NG',
    });
  });

  it('falls back to the country alone, and ignores unknown or invalid countries', () => {
    expect(requestContext(fakeRequest({ 'cf-ipcountry': 'GB' })).location).toBe('GB');
    expect(
      requestContext(fakeRequest({ 'cf-ipcountry': 'XX', 'cf-ipcity': 'Nowhere' })).location,
    ).toBeNull();
    expect(requestContext(fakeRequest({ 'cf-ipcountry': 'GBR' })).location).toBeNull();
    expect(requestContext(fakeRequest({})).location).toBeNull();
  });

  it('truncates long user agents and treats a missing IP as unknown', () => {
    const context = requestContext(fakeRequest({ 'user-agent': 'a'.repeat(600) }, ''));
    expect(context.userAgent).toHaveLength(512);
    expect(context.ipAddress).toBeNull();
  });
});
