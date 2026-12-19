import { describe, expect, it, vi } from 'vitest';

import type { HttpClient } from '@/services/http/http-client';

import {
  DEFAULT_TICKET_QUERY,
  SUPPORT_ENDPOINTS,
  supportAgentsSchema,
  supportSummarySchema,
  ticketDetailSchema,
  ticketPageSchema,
} from './contract';
import { createHttpSupportApi } from './http-support-api';

function client() {
  const request = vi.fn().mockResolvedValue({});
  const requestBlob = vi.fn().mockResolvedValue(new Blob(['x']));
  const requestText = vi.fn();
  return {
    http: { request, requestBlob, requestText } as unknown as HttpClient,
    request,
    requestBlob,
  };
}

const ROW = {
  id: 't1',
  number: 1042,
  reference: 'TCK-1042',
  subject: 'Video froze',
  topic: 'video',
  priority: 'urgent',
  status: 'open',
  candidate: { id: 'u1', name: 'Grace Wanjiru', photoUrl: null, email: 'grace@example.com' },
  assignee: null,
  createdAt: '2026-12-18T10:00:00.000Z',
  lastActivityAt: '2026-12-18T10:00:00.000Z',
  waitingSince: '2026-12-18T10:00:00.000Z',
  overdue: true,
  replyCount: 0,
  hasAttachments: true,
};

describe('SUPPORT_ENDPOINTS', () => {
  it('builds the list address with only the filters that are on', () => {
    expect(SUPPORT_ENDPOINTS.list(DEFAULT_TICKET_QUERY)).toBe('admin/support/tickets');
    expect(
      SUPPORT_ENDPOINTS.list({
        status: 'awaiting-candidate',
        search: '  TCK-1042 ',
        priority: 'urgent',
        topic: 'billing',
        assignee: 'me',
        from: '2026-12-01',
        to: '2026-12-18',
        page: 3,
      }),
    ).toBe(
      'admin/support/tickets?status=awaiting-candidate&priority=urgent&topic=billing&assignee=me&search=TCK-1042&from=2026-12-01&to=2026-12-18&page=3',
    );
  });

  it('caps the search at 100 characters and encodes ids', () => {
    const long = SUPPORT_ENDPOINTS.list({ ...DEFAULT_TICKET_QUERY, search: 'a'.repeat(150) });
    expect(long).toBe(`admin/support/tickets?search=${'a'.repeat(100)}`);
    expect(SUPPORT_ENDPOINTS.screenshot('t/1', 'm 2')).toBe(
      'admin/support/tickets/t%2F1/messages/m%202/screenshot',
    );
  });
});

describe('createHttpSupportApi', () => {
  it('reads tickets, agents and the summary with the access token', async () => {
    const { http, request } = client();
    const api = createHttpSupportApi(http);
    await api.listTickets({ ...DEFAULT_TICKET_QUERY, assignee: 'unassigned' });
    await api.getTicket('t1');
    await api.listAgents();
    await api.getSummary();
    expect(request.mock.calls).toEqual([
      [
        'admin/support/tickets?assignee=unassigned',
        { authenticated: true, schema: ticketPageSchema },
      ],
      ['admin/support/tickets/t1', { authenticated: true, schema: ticketDetailSchema }],
      ['admin/support/agents', { authenticated: true, schema: supportAgentsSchema }],
      ['admin/support/summary', { authenticated: true, schema: supportSummarySchema }],
    ]);
  });

  it('fetches a screenshot as bytes', async () => {
    const { http, requestBlob } = client();
    const blob = await createHttpSupportApi(http).getScreenshot('t1', 't1');
    expect(blob).toBeInstanceOf(Blob);
    expect(requestBlob).toHaveBeenCalledWith('admin/support/tickets/t1/messages/t1/screenshot', {
      authenticated: true,
    });
  });

  it('sends replies, notes, assignments and changes', async () => {
    const { http, request } = client();
    const api = createHttpSupportApi(http);
    await api.reply('t1', 'Hello', false);
    await api.reply('t1', 'Fixed', true);
    await api.addNote('t1', 'Checked logs');
    await api.assign('t1', 'adm_2');
    await api.assign('t1', null);
    await api.update('t1', { priority: 'high' });
    const send = (method: string, body: object) => ({
      method,
      authenticated: true,
      body,
      schema: ticketDetailSchema,
    });
    expect(request.mock.calls).toEqual([
      ['admin/support/tickets/t1/replies', send('POST', { message: 'Hello' })],
      ['admin/support/tickets/t1/replies', send('POST', { message: 'Fixed', resolve: true })],
      ['admin/support/tickets/t1/notes', send('POST', { note: 'Checked logs' })],
      ['admin/support/tickets/t1/assign', send('POST', { administratorId: 'adm_2' })],
      ['admin/support/tickets/t1/assign', send('POST', { administratorId: null })],
      ['admin/support/tickets/t1', send('PATCH', { priority: 'high' })],
    ]);
  });
});

describe('schemas', () => {
  it('parse a ticket page and reject unknown statuses', () => {
    const page = {
      items: [ROW],
      total: 1,
      page: 1,
      pageSize: 20,
      counts: { all: 1, open: 1, awaitingCandidate: 0, resolved: 0, closed: 0 },
    };
    expect(ticketPageSchema.parse(page)).toEqual(page);
    expect(() =>
      ticketPageSchema.parse({ ...page, items: [{ ...ROW, status: 'pending' }] }),
    ).toThrow();
  });

  it('parse a ticket with its thread, notes and history', () => {
    const detail = {
      ...ROW,
      relatedSession: null,
      deviceDetails: 'Chrome on Windows',
      firstRespondedAt: null,
      resolvedAt: null,
      closedAt: null,
      replyDueAt: '2026-12-18T11:00:00.000Z',
      candidate: {
        ...ROW.candidate,
        reference: 'usr_2f81c0aa',
        status: 'active',
        joinedAt: '2026-01-01T00:00:00.000Z',
        ticketCount: 2,
      },
      thread: [
        {
          id: 't1',
          kind: 'note',
          author: { id: 'adm_1', name: 'Daniel Ubani', photoUrl: null },
          body: 'Internal',
          hasScreenshot: false,
          createdAt: ROW.createdAt,
        },
      ],
      history: [
        {
          id: 'h1',
          kind: 'assigned',
          actor: { kind: 'administrator', name: 'Daniel Ubani' },
          from: null,
          to: 'Kemi Adeyemi',
          createdAt: ROW.createdAt,
        },
      ],
    };
    expect(ticketDetailSchema.parse(detail)).toEqual(detail);
  });
});
