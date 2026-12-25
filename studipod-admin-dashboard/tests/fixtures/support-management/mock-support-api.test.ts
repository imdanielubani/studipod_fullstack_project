import { describe, expect, it } from 'vitest';

import {
  DEFAULT_TICKET_QUERY,
  SUPPORT_ERROR_CODES,
} from '@/features/support-management/api/contract';
import { createMockSupportApi } from '@tests/fixtures/support-management/mock-support-api';

const api = () => createMockSupportApi({ latencyMs: 0 });

describe('createMockSupportApi', () => {
  it('lists tickets with counts per status, latest activity first', async () => {
    const page = await api().listTickets(DEFAULT_TICKET_QUERY);
    expect(page.total).toBe(12);
    expect(page.counts).toEqual({
      all: 12,
      open: 7,
      awaitingCandidate: 2,
      resolved: 2,
      closed: 1,
    });
    const times = page.items.map((t) => t.lastActivityAt);
    expect([...times].sort().reverse()).toEqual(times);
  });

  it('filters by status, priority, assignee and search; counts ignore the status', async () => {
    const support = api();
    const open = await support.listTickets({ ...DEFAULT_TICKET_QUERY, status: 'open' });
    expect(open.items.every((t) => t.status === 'open')).toBe(true);
    expect(open.counts.all).toBe(12);

    const urgent = await support.listTickets({ ...DEFAULT_TICKET_QUERY, priority: 'urgent' });
    expect(urgent.items.map((t) => t.reference).sort()).toEqual(['TCK-1042', 'TCK-1052']);

    const mine = await support.listTickets({ ...DEFAULT_TICKET_QUERY, assignee: 'me' });
    expect(mine.items.every((t) => t.assignee?.id === 'adm_1')).toBe(true);
    const nobody = await support.listTickets({ ...DEFAULT_TICKET_QUERY, assignee: 'unassigned' });
    expect(nobody.items.every((t) => t.assignee === null)).toBe(true);

    const byNumber = await support.listTickets({ ...DEFAULT_TICKET_QUERY, search: 'tck-1043' });
    expect(byNumber.items.map((t) => t.reference)).toEqual(['TCK-1043']);
    const byName = await support.listTickets({ ...DEFAULT_TICKET_QUERY, search: 'chiamaka' });
    expect(byName.items).toHaveLength(1);
  });

  it('pages twenty at a time', async () => {
    const support = createMockSupportApi({ latencyMs: 0, pageSize: 5 });
    const third = await support.listTickets({ ...DEFAULT_TICKET_QUERY, page: 3 });
    expect(third.items).toHaveLength(2);
    expect(third.total).toBe(12);
  });

  it('replies (Pending on candidate, or Resolved) and adds notes', async () => {
    const support = api();
    const [first] = (await support.listTickets({ ...DEFAULT_TICKET_QUERY, search: '1042' })).items;
    const replied = await support.reply(first!.id, '  We are on it. ', false);
    expect(replied.status).toBe('awaiting-candidate');
    expect(replied.firstRespondedAt).not.toBeNull();
    expect(replied.waitingSince).toBeNull();
    expect(replied.thread.at(-1)).toMatchObject({ kind: 'agent', body: 'We are on it.' });

    const resolved = await support.reply(first!.id, 'Fixed now.', true);
    expect(resolved.status).toBe('resolved');
    expect(resolved.resolvedAt).not.toBeNull();

    const noted = await support.addNote(first!.id, 'Checked the logs');
    expect(noted.thread.at(-1)?.kind).toBe('note');
    expect(noted.history[0]?.kind).toBe('note');

    await expect(support.reply(first!.id, '   ', false)).rejects.toMatchObject({
      code: SUPPORT_ERROR_CODES.validation,
    });
  });

  it('assigns only support agents, unassigns and changes properties', async () => {
    const support = api();
    const id = (await support.listTickets(DEFAULT_TICKET_QUERY)).items[0]!.id;
    const assigned = await support.assign(id, 'adm_2');
    expect(assigned.assignee?.name).toBe('Kemi Adeyemi');
    expect((await support.assign(id, null)).assignee).toBeNull();
    await expect(support.assign(id, 'adm_99')).rejects.toMatchObject({
      status: 409,
      code: SUPPORT_ERROR_CODES.invalidAssignee,
    });

    const changed = await support.update(id, { priority: 'low', topic: 'other', status: 'closed' });
    expect(changed).toMatchObject({ priority: 'low', topic: 'other', status: 'closed' });
    expect(changed.closedAt).not.toBeNull();
    await expect(support.update(id, {})).rejects.toMatchObject({
      code: SUPPORT_ERROR_CODES.validation,
    });
  });

  it('returns screenshots as bytes and 404s without one', async () => {
    const support = api();
    const ticket = (await support.listTickets({ ...DEFAULT_TICKET_QUERY, search: '1042' }))
      .items[0]!;
    const blob = await support.getScreenshot(ticket.id, ticket.id);
    expect(blob.type).toBe('image/png');
    const other = (await support.listTickets({ ...DEFAULT_TICKET_QUERY, search: '1043' }))
      .items[0]!;
    await expect(support.getScreenshot(other.id, other.id)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('reports agents with their loads and the summary', async () => {
    const support = api();
    const agents = await support.listAgents();
    expect(agents.capacity).toBe(8);
    expect(agents.items.find((a) => a.isYou)?.id).toBe('adm_1');
    expect(agents.unassigned).toBe(4);
    const summary = await support.getSummary();
    expect(summary).toMatchObject({ open: 7, awaitingCandidate: 2, unassigned: 4 });
    expect(summary.waitingFirstReply).toBe(4);
  });
});
