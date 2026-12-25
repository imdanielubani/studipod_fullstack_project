import { exportDocument, type ExportRecords } from './data-export-document';

const NOW = new Date('2026-12-15T10:00:00Z');
const ME = 'u1';
const SAM = { firstName: 'Sam', lastName: 'Adeyemi' };
const ADA = { firstName: 'Ada', lastName: 'Obi' };

function records(): ExportRecords {
  return {
    user: {
      id: ME,
      email: 'amara.okafor@example.com',
      firstName: 'Amara',
      lastName: 'Okafor',
      mobileNumber: '+447700900123',
      status: 'ACTIVE',
      plan: 'PLUS',
      emailVerifiedAt: NOW,
      passwordHash: '$argon2id$secret',
      passwordChangedAt: null,
      termsAcceptedAt: NOW,
      onboardingCompletedAt: NOW,
      showOnlineStatus: true,
      showReadReceipts: false,
      whoCanMessage: 'PARTNERS_GROUPS',
      createdAt: NOW,
      lastActiveAt: null,
    },
    onboarding: {
      answers: { location: { homeCountry: 'GB' } },
      completedSteps: ['location'],
      finishedAt: NOW,
    },
    identities: [{ provider: 'GOOGLE', email: 'amara@gmail.com', createdAt: NOW, lastUsedAt: NOW }],
    notificationPreferences: [{ group: 'messages', email: false, push: true }],
    quietHours: null,
    preferences: {
      language: 'en-GB',
      timeFormat: '24h',
      dateFormat: 'iso',
      weekStart: 'sunday',
      secondTimeZone: 'America/New_York',
      cookiePreferences: true,
      cookieAnalytics: false,
      consentUpdatedAt: NOW,
      updatedAt: NOW,
    },
    consentRecords: [{ preferences: true, analytics: false, source: 'SIGN_IN', createdAt: NOW }],
    partnerships: [
      {
        createdAt: NOW,
        endedAt: null,
        userAId: ME,
        userA: { firstName: 'Amara', lastName: 'Okafor' },
        userB: SAM,
      },
      {
        createdAt: NOW,
        endedAt: NOW,
        userAId: 'u3',
        userA: ADA,
        userB: { firstName: 'Amara', lastName: 'Okafor' },
      },
    ],
    requestsSent: [],
    requestsReceived: [
      {
        examId: 'final-frca',
        note: 'Hi!',
        status: 'ACCEPTED',
        createdAt: NOW,
        respondedAt: NOW,
        sender: SAM,
      },
    ],
    blocks: [],
    sessionSeats: [
      {
        role: 'GUEST',
        response: 'ACCEPTED',
        respondedAt: NOW,
        leftAt: null,
        session: {
          id: 's1',
          title: 'Pharmacology',
          subject: 'Pharmacology',
          examId: 'final-frca',
          kind: 'BOOKED',
          status: 'CONFIRMED',
          startsAt: NOW,
          endsAt: NOW,
          minutes: 60,
          message: null,
          cancelledAt: null,
          cancelMessage: null,
          organiser: SAM,
          participants: [
            { userId: ME, user: { firstName: 'Amara', lastName: 'Okafor' } },
            { userId: 'u2', user: SAM },
          ],
        },
      },
    ],
    conversations: [
      {
        id: 'c1',
        createdAt: NOW,
        userAId: 'u2',
        userA: SAM,
        userB: { firstName: 'Amara', lastName: 'Okafor' },
        group: null,
      },
      {
        id: 'c2',
        createdAt: NOW,
        userAId: null,
        userA: null,
        userB: null,
        group: { name: 'FRCA crew' },
      },
    ],
    messagesSent: [
      {
        id: 'm1',
        conversationId: 'c1',
        body: 'See you at 7',
        createdAt: NOW,
        editedAt: null,
        deletedAt: null,
        removedAt: null,
        replyToId: null,
        attachment: null,
      },
    ],
    groupMemberships: [],
    notifications: [],
    supportTickets: [],
    reportsMade: [
      {
        reason: 'NO_SHOW',
        details: 'Didn’t join',
        source: 'sessions',
        status: 'OPEN',
        createdAt: NOW,
        reported: ADA,
      },
    ],
    groupReportsMade: [],
    resourcesAdded: [
      {
        title: 'Sepsis First Hour Notes',
        description: 'My notes.',
        fileType: 'PDF',
        sizeBytes: 2048,
        originalFileName: 'sepsis.pdf',
        status: 'LIVE',
        downloadCount: 3,
        createdAt: NOW,
        editedAt: null,
        exam: { name: 'PLAB 1' },
        category: null,
      },
    ],
    resourceDownloads: [{ createdAt: NOW, resource: { title: 'SQE1 Contract Law Essentials' } }],
    resourceReportsMade: [],
    appeals: [],
    deactivationRequest: null,
  };
}

describe('exportDocument', () => {
  it('holds the account, but never the password hash', () => {
    const document = exportDocument(records(), NOW);
    expect(document).toMatchObject({
      format: 'studipod-data-export',
      version: 1,
      account: {
        email: 'amara.okafor@example.com',
        mobile: '+447700900123',
        hasPassword: true,
        plan: 'plus',
      },
      settings: { whoCanMessage: 'partners-groups', showReadReceipts: false },
      signInMethods: [{ provider: 'google', email: 'amara@gmail.com' }],
    });
    expect(JSON.stringify(document)).not.toContain('argon2');
  });

  it('holds the language and region choices, or null while they are the defaults', () => {
    const saved = exportDocument(records(), NOW) as { settings: Record<string, unknown> };
    expect(saved.settings.languageAndRegion).toEqual({
      language: 'en-GB',
      timeFormat: '24h',
      dateFormat: 'iso',
      weekStart: 'sunday',
      secondTimeZone: 'America/New_York',
      updatedAt: NOW.toISOString(),
    });
    const defaults = exportDocument({ ...records(), preferences: null }, NOW) as {
      settings: Record<string, unknown>;
    };
    expect(defaults.settings.languageAndRegion).toBeNull();
    expect(defaults.settings.cookies).toBeNull();
  });

  it('holds the cookie choices and every one saved', () => {
    const document = exportDocument(records(), NOW) as { settings: Record<string, unknown> };
    expect(document.settings.cookies).toEqual({
      essential: true,
      preferences: true,
      analytics: false,
      savedAt: NOW.toISOString(),
    });
    expect(document.settings.cookieChoiceHistory).toEqual([
      { preferences: true, analytics: false, from: 'sign-in', savedAt: NOW.toISOString() },
    ]);
  });

  it('names the other person in partnerships, sessions and conversations, never them', () => {
    const document = exportDocument(records(), NOW);
    expect(document.partners).toEqual([
      { partner: 'Sam Adeyemi', since: NOW.toISOString(), endedAt: null },
      { partner: 'Ada Obi', since: NOW.toISOString(), endedAt: NOW.toISOString() },
    ]);
    expect(document.sessions).toEqual([
      expect.objectContaining({
        organiser: 'Sam Adeyemi',
        with: ['Sam Adeyemi'],
        yourRole: 'guest',
      }),
    ]);
    expect(document.conversations).toEqual([
      { id: 'c1', startedAt: NOW.toISOString(), with: 'Sam Adeyemi' },
      { id: 'c2', startedAt: NOW.toISOString(), group: 'FRCA crew' },
    ]);
    expect(document.messagesSent).toEqual([
      expect.objectContaining({ id: 'm1', text: 'See you at 7', conversationId: 'c1' }),
    ]);
  });

  it('keeps reports they made with only the reported person’s name', () => {
    const document = exportDocument(records(), NOW) as { reportsMade: { people: unknown[] } };
    expect(document.reportsMade.people).toEqual([
      {
        about: 'Ada Obi',
        reason: 'no-show',
        details: 'Didn’t join',
        from: 'sessions',
        status: 'open',
        sentAt: NOW.toISOString(),
      },
    ]);
  });

  it('holds the resources they added and the ones they downloaded', () => {
    const document = exportDocument(records(), NOW) as {
      resources: { added: unknown[]; downloads: unknown[] };
    };
    expect(document.resources.added).toEqual([
      {
        title: 'Sepsis First Hour Notes',
        description: 'My notes.',
        for: 'PLAB 1',
        fileType: 'pdf',
        fileName: 'sepsis.pdf',
        sizeBytes: 2048,
        status: 'live',
        downloads: 3,
        addedAt: NOW.toISOString(),
        editedAt: null,
      },
    ]);
    expect(document.resources.downloads).toEqual([
      { resource: 'SQE1 Contract Law Essentials', downloadedAt: NOW.toISOString() },
    ]);
  });
});
