import {
  abilitiesOf,
  canChangeRole,
  canRemove,
  cantCreateReason,
  cleanDescription,
  discoverWindow,
  groupInitials,
  spotsLeft,
  successorOf,
} from './group-rules';

const day = (n: number): Date => new Date(Date.UTC(2026, 0, n));

describe('study group rules', () => {
  it('lets the owner do everything and moderators run the group day to day', () => {
    expect(abilitiesOf('owner')).toEqual({
      edit: true,
      delete: true,
      invite: true,
      removeMembers: true,
      changeRoles: true,
      transfer: true,
    });
    expect(abilitiesOf('moderator')).toEqual({
      edit: true,
      delete: false,
      invite: true,
      removeMembers: true,
      changeRoles: false,
      transfer: false,
    });
    expect(Object.values(abilitiesOf('member')).some(Boolean)).toBe(false);
    expect(Object.values(abilitiesOf(null)).some(Boolean)).toBe(false);
  });

  it('lets the owner remove anyone else and moderators plain members only', () => {
    expect(canRemove('owner', 'moderator')).toBe(true);
    expect(canRemove('owner', 'member')).toBe(true);
    expect(canRemove('owner', 'owner')).toBe(false);
    expect(canRemove('moderator', 'member')).toBe(true);
    expect(canRemove('moderator', 'moderator')).toBe(false);
    expect(canRemove('member', 'member')).toBe(false);
    expect(canRemove(null, 'member')).toBe(false);
  });

  it('lets only the owner change roles, never their own', () => {
    expect(canChangeRole('owner', 'member')).toBe(true);
    expect(canChangeRole('owner', 'moderator')).toBe(true);
    expect(canChangeRole('owner', 'owner')).toBe(false);
    expect(canChangeRole('moderator', 'member')).toBe(false);
  });

  it('checks email, then plan, then the owned group limit before creating', () => {
    expect(cantCreateReason({ emailVerified: false, groupsMax: 0, ownedGroups: 10 })).toBe(
      'emailNotVerified',
    );
    expect(cantCreateReason({ emailVerified: true, groupsMax: 0, ownedGroups: 0 })).toBe(
      'planRequired',
    );
    expect(cantCreateReason({ emailVerified: true, groupsMax: 10, ownedGroups: 10 })).toBe(
      'groupLimit',
    );
    expect(cantCreateReason({ emailVerified: true, groupsMax: 10, ownedGroups: 9 })).toBeNull();
    // The limit comes from the plan, not a fixed number.
    expect(cantCreateReason({ emailVerified: true, groupsMax: 3, ownedGroups: 3 })).toBe(
      'groupLimit',
    );
  });

  it('counts members and pending invitations against the limit, never below zero', () => {
    expect(spotsLeft({ memberLimit: 50, memberCount: 10, pendingInvitations: 5 })).toBe(35);
    expect(spotsLeft({ memberLimit: 3, memberCount: 2, pendingInvitations: 1 })).toBe(0);
    expect(spotsLeft({ memberLimit: 3, memberCount: 3, pendingInvitations: 2 })).toBe(0);
  });

  it('takes initials from the first two words with letters', () => {
    expect(groupInitials('Final FRCA, Sep 2027')).toBe('FF');
    expect(groupInitials('2027 plab crew')).toBe('PC');
    expect(groupInitials('anatomy')).toBe('A');
    expect(groupInitials('Émile study')).toBe('ÉS');
  });

  it('passes a group to the longest-standing moderator, else member, else nobody', () => {
    const owner = { id: 'o', role: 'owner' as const, joinedAt: day(1) };
    const oldMember = { id: 'm1', role: 'member' as const, joinedAt: day(2) };
    const newModerator = { id: 'mod2', role: 'moderator' as const, joinedAt: day(5) };
    const oldModerator = { id: 'mod1', role: 'moderator' as const, joinedAt: day(3) };
    expect(successorOf([owner, oldMember, newModerator, oldModerator])?.id).toBe('mod1');
    expect(successorOf([owner, { ...oldMember, joinedAt: day(4) }, oldMember])?.id).toBe('m1');
    expect(successorOf([owner])).toBeNull();
  });

  it('trims the description and treats empty as none', () => {
    expect(cleanDescription('  Weekly mocks  ')).toBe('Weekly mocks');
    expect(cleanDescription('   ')).toBeNull();
    expect(cleanDescription(null)).toBeNull();
    expect(cleanDescription(undefined)).toBeNull();
  });

  it("pages Discover with the candidate's own groups first, then the others", () => {
    expect(discoverWindow(1, 20, 3)).toEqual({
      joined: { skip: 0, take: 3 },
      others: { skip: 0, take: 17 },
    });
    expect(discoverWindow(2, 20, 3)).toEqual({
      joined: { skip: 3, take: 0 },
      others: { skip: 17, take: 20 },
    });
    expect(discoverWindow(2, 20, 25)).toEqual({
      joined: { skip: 20, take: 5 },
      others: { skip: 0, take: 15 },
    });
    expect(discoverWindow(1, 20, 0)).toEqual({
      joined: { skip: 0, take: 0 },
      others: { skip: 0, take: 20 },
    });
    expect(discoverWindow(1, 20, 20)).toEqual({
      joined: { skip: 0, take: 20 },
      others: { skip: 0, take: 0 },
    });
  });
});
