import { eventPushTag, pushActionsFor } from '../push-notifications/push-actions';
import { NotificationContentService } from './notification-content.service';

const SESSION_ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';

describe('event notices: push buttons and tags', () => {
  it('gives "partner waiting" a Join button and a mention a Reply button', () => {
    expect(
      pushActionsFor('session.partner-waiting', { sessionId: SESSION_ID }, '/sessions/x'),
    ).toEqual([{ action: 'join', href: `/sessions/${SESSION_ID}` }]);
    expect(pushActionsFor('group.mention', {}, '/messages/c1')).toEqual([
      { action: 'reply', href: '/messages/c1' },
    ]);
    expect(pushActionsFor('partner.request-expiring', {}, '/partners?tab=requests')).toEqual([
      { action: 'view', href: '/partners?tab=requests' },
    ]);
    expect(pushActionsFor('message.reaction', { messageId: 'm1' }, '/messages/c1')).toEqual([]);
  });

  it('tags grouped pushes per message or group, so they replace only their own', () => {
    expect(eventPushTag('message.reaction', { messageId: 'm1', conversationId: 'c1' })).toBe(
      'reaction:m1',
    );
    expect(eventPushTag('group.mention', { conversationId: 'c1', groupId: 'g1' })).toBe(
      'mention:c1',
    );
    expect(eventPushTag('group.member-joined', { groupId: 'g1' })).toBe('group.member-joined:g1');
    expect(eventPushTag('group.removed', { groupId: 'g1' })).toBe('group.removed:g1');
    expect(eventPushTag('group.message', { conversationId: 'c1', groupId: 'g1' })).toBeNull();
    expect(eventPushTag('session.reminder', { sessionId: 's1' })).toBeNull();
  });
});

describe('event notices: words', () => {
  const service = new NotificationContentService(
    {} as never,
    {
      webappUrl: 'https://app.studipod.com',
    } as never,
  );
  const person = (id: string, firstName: string, lastName: string) => ({
    id,
    firstName,
    lastName,
    email: `${id}@example.com`,
    photoKey: null,
    status: 'ACTIVE',
  });
  const lookups = {
    people: new Map([
      ['me', person('me', 'Chiamaka', 'Eze')],
      ['sarah', person('sarah', 'Sarah', 'Okafor')],
    ]),
    sessions: new Map(),
    messages: new Map(),
    timeZones: new Map(),
    groups: new Map([['g1', 'Final FRCA, Sep 2027']]),
  };

  it('names the latest person and how many others on grouped notices', () => {
    const field = (key: string, count: number) =>
      service.fields(
        { key, userId: 'me', data: { groupId: 'g1', actorId: 'sarah', count } },
        lookups,
      ).data.partnerName;
    expect(field('group.member-joined', 1)).toBe('Sarah Okafor');
    expect(field('group.member-joined', 2)).toBe('Sarah Okafor and 1 other');
    expect(field('message.reaction', 4)).toBe('Sarah Okafor and 3 others');
    // Not grouped: the count never changes the name.
    expect(field('group.mention', 3)).toBe('Sarah Okafor');
  });

  it('fills the reaction and the group name', () => {
    const { data } = service.fields(
      {
        key: 'message.reaction',
        userId: 'me',
        data: { conversationId: 'c1', messageId: 'm1', actorId: 'sarah', reaction: '🎉' },
      },
      lookups,
    );
    expect(data.reaction).toBe('🎉');
    expect(data.link).toBe('https://app.studipod.com/messages/c1');
    const group = service.fields(
      { key: 'group.deleted', userId: 'me', data: { groupId: 'g1' } },
      lookups,
    );
    expect(group.data.groupName).toBe('Final FRCA, Sep 2027');
    expect(group.data.link).toBe('https://app.studipod.com/groups');
  });
});
