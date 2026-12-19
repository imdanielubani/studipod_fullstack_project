import { eventFor, eventKey, planFor, type CalendarSession } from './calendar-event-content';

const START = new Date('2026-12-21T18:00:00.000Z');
const END = new Date('2026-12-21T19:00:00.000Z');

function session(overrides: Partial<CalendarSession> = {}): CalendarSession {
  return {
    id: '019b0000-0000-7000-8000-000000000001',
    title: 'Pharmacology practice',
    subject: 'Pharmacology',
    status: 'CONFIRMED',
    startsAt: START,
    endsAt: END,
    participants: [seat('amara', 'Amara', 'Okafor'), seat('daniel', 'Daniel', 'Ubani')],
    ...overrides,
  };
}

function seat(userId: string, firstName: string, lastName: string, extra = {}) {
  return { userId, response: 'ACCEPTED', leftAt: null, user: { firstName, lastName }, ...extra };
}

const context = {
  connectionId: 'conn-1',
  webappUrl: 'https://app.studipod.com/',
  timeZone: 'Europe/London',
};

describe('planFor', () => {
  it('writes a confirmed session the person is booked into', () => {
    expect(planFor(session(), 'amara')).toBe('write');
  });

  it('removes cancelled, declined, withdrawn, expired and deleted sessions', () => {
    for (const status of ['CANCELLED', 'DECLINED', 'WITHDRAWN', 'EXPIRED', 'PROPOSED']) {
      expect(planFor(session({ status }), 'amara')).toBe('remove');
    }
    expect(planFor(null, 'amara')).toBe('remove');
  });

  it('removes it for someone who declined or left, or isn’t in it', () => {
    const left = session({
      participants: [seat('amara', 'Amara', 'Okafor', { leftAt: new Date() })],
    });
    expect(planFor(left, 'amara')).toBe('remove');
    const declined = session({
      participants: [seat('amara', 'Amara', 'Okafor', { response: 'DECLINED' })],
    });
    expect(planFor(declined, 'amara')).toBe('remove');
    expect(planFor(session(), 'someone-else')).toBe('remove');
  });

  it('leaves finished sessions as they are', () => {
    expect(planFor(session({ status: 'COMPLETED' }), 'amara')).toBe('keep');
    expect(planFor(session({ status: 'NO_SHOW' }), 'amara')).toBe('keep');
  });
});

describe('eventFor', () => {
  it('names the partner in full and links to the session', () => {
    const event = eventFor(session(), 'amara', context);
    expect(event.title).toBe('StudiPod session with Daniel Ubani');
    expect(event.link).toBe(
      'https://app.studipod.com/sessions/019b0000-0000-7000-8000-000000000001',
    );
    expect(event.description).toContain(event.link);
    expect(event.description).not.toContain('—');
    expect(event.startsAt).toEqual(START);
    expect(event.timeZone).toBe('Europe/London');
  });

  it('uses the session title for a group, with everyone else named', () => {
    const group = session({
      participants: [
        seat('amara', 'Amara', 'Okafor'),
        seat('daniel', 'Daniel', 'Ubani'),
        seat('chiamaka', 'Chiamaka', 'Eze'),
        seat('sam', 'Sam', 'Adeyemi', { leftAt: new Date() }),
      ],
    });
    const event = eventFor(group, 'amara', context);
    expect(event.title).toBe('StudiPod: Pharmacology practice');
    expect(event.description).toContain('With Daniel Ubani, Chiamaka Eze');
    expect(event.description).not.toContain('Sam');
  });

  it('keeps the same key and hash until something shown changes', () => {
    const first = eventFor(session(), 'amara', context);
    expect(first.key).toBe(eventKey('conn-1', session().id));
    expect(first.key).toMatch(/^[a-v0-9]+$/);
    expect(eventFor(session(), 'amara', context).hash).toBe(first.hash);
    const moved = eventFor(
      session({
        startsAt: new Date('2026-12-22T18:00:00Z'),
        endsAt: new Date('2026-12-22T19:00:00Z'),
      }),
      'amara',
      context,
    );
    expect(moved.hash).not.toBe(first.hash);
    expect(moved.key).toBe(first.key);
  });
});
