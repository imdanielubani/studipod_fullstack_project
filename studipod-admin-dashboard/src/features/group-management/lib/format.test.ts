import { describe, expect, it } from 'vitest';

import type { GroupEvent } from '../api/contract';
import { actionsFor, formatMembers, historyText, plural } from './format';

const person = (fullName: string) => ({
  id: fullName,
  fullName,
  initials: 'XX',
  photoUrl: null,
  reference: 'usr_1',
});

function event(overrides: Partial<GroupEvent>): GroupEvent {
  return {
    id: 'e1',
    kind: 'created',
    actor: null,
    administrator: null,
    subject: null,
    reason: null,
    at: '2026-12-01T10:00:00.000Z',
    ...overrides,
  } as GroupEvent;
}

describe('actionsFor', () => {
  it('offers only what the status allows', () => {
    expect(actionsFor('active')).toEqual(['suspend', 'delete', 'removeMember', 'transfer']);
    expect(actionsFor('suspended')).toEqual(['restore', 'delete', 'removeMember', 'transfer']);
    expect(actionsFor('deleted')).toEqual([]);
  });
});

describe('historyText', () => {
  it('names the administrator, the candidate or StudiPod with full names', () => {
    expect(historyText(event({ kind: 'created', actor: person('Chiamaka Eze') }))).toBe(
      'Chiamaka Eze created the group',
    );
    expect(
      historyText(
        event({
          kind: 'suspended',
          actor: person('Chiamaka Eze'),
          administrator: { id: 'adm_2', fullName: 'Kemi Adeyemi' },
        }),
      ),
    ).toBe('Kemi Adeyemi suspended the group');
    expect(
      historyText(
        event({
          kind: 'memberRemoved',
          administrator: { id: 'adm_1', fullName: 'Daniel Ubani' },
          subject: person('Daniel Mensah'),
        }),
      ),
    ).toBe('Daniel Ubani removed Daniel Mensah');
    expect(historyText(event({ kind: 'ownershipTransferred', actor: person('Aisha Khan') }))).toBe(
      'Aisha Khan made a former member the group admin',
    );
    expect(historyText(event({ kind: 'deleted' }))).toBe(
      'The group was deleted when its last member left',
    );
  });
});

describe('counts', () => {
  it('formats members and plurals', () => {
    expect(formatMembers({ memberCount: 6, memberLimit: 50 })).toBe('6 of 50');
    expect(plural(1, 'group')).toBe('1 group');
    expect(plural(1200, 'group')).toBe('1,200 groups');
  });
});
