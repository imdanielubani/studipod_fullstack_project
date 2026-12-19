import { NotificationContentService, previewText } from './notification-content.service';

describe('previewText', () => {
  it('shows the words of a message, or a file’s caption', () => {
    expect(previewText({ body: 'See you at 7', attachment: null })).toBe('See you at 7');
    expect(
      previewText({ body: 'The ECG', attachment: { kind: 'image', fileName: 'ecg.jpg' } }),
    ).toBe('The ECG');
  });

  it('says what was sent when a file has no caption', () => {
    expect(previewText({ body: '', attachment: { kind: 'image', fileName: 'photo.jpg' } })).toBe(
      'Sent a photo',
    );
    expect(previewText({ body: '', attachment: { kind: 'pdf', fileName: 'Notes.pdf' } })).toBe(
      'Sent a PDF: Notes.pdf',
    );
  });

  it('says a post was shared when it has no note, and shows the note when it has one', () => {
    expect(previewText({ body: '', attachment: null, sharedPostId: 'post-1' })).toBe(
      'Shared a post',
    );
    expect(previewText({ body: 'Read this', attachment: null, sharedPostId: 'post-1' })).toBe(
      'Read this',
    );
  });

  it('says a profile was shared when it has no note, and shows the note when it has one', () => {
    expect(previewText({ body: '', attachment: null, sharedProfileId: 'user-1' })).toBe(
      'Shared a profile',
    );
    expect(previewText({ body: '  ', attachment: null, sharedProfileId: 'user-1' })).toBe(
      'Shared a profile',
    );
    expect(
      previewText({ body: 'Study with them', attachment: null, sharedProfileId: 'user-1' }),
    ).toBe('Study with them');
  });

  it('says a reply to the reader’s story is one, with its words or emoji', () => {
    expect(previewText({ body: 'Good luck!', attachment: null, storyId: 'story-1' })).toBe(
      'Replied to your story: Good luck!',
    );
    expect(previewText({ body: ' 🔥 ', attachment: null, storyId: 'story-1' })).toBe(
      'Replied to your story: 🔥',
    );
  });
});

describe('NotificationContentService.fields', () => {
  const service = new NotificationContentService(
    {} as never,
    {
      webappUrl: 'https://app.studipod.com/',
    } as never,
  );
  const reader = {
    id: 'u1',
    firstName: 'Chiamaka',
    lastName: 'Eze',
    email: 'c@example.com',
    photoKey: null,
    status: 'ACTIVE',
  };
  const lookups = {
    people: new Map([
      ['u1', reader],
      ['u2', { ...reader, id: 'u2', firstName: 'Daniel', lastName: 'Ubani' }],
    ]),
    sessions: new Map(),
    messages: new Map(),
    timeZones: new Map(),
    announcements: new Map([['a1', { title: 'New: study groups', body: 'Try them today.' }]]),
  };

  it('fills an announcement’s title and message, from StudiPod', () => {
    const { data, actor } = service.fields(
      { key: 'account.announcement', userId: 'u1', data: { announcementId: 'a1' } },
      lookups,
    );
    expect(actor).toBeNull();
    expect(data).toMatchObject({
      announcementTitle: 'New: study groups',
      announcementBody: 'Try them today.',
      partnerName: 'StudiPod',
      link: 'https://app.studipod.com/notifications',
    });
  });

  it('names the other person in full for partner requests', () => {
    const { data, actor } = service.fields(
      { key: 'partner.request-received', userId: 'u1', data: { requestId: 'r1', actorId: 'u2' } },
      lookups,
    );
    expect(actor?.id).toBe('u2');
    expect(data.partnerName).toBe('Daniel Ubani');
    expect(data.link).toBe('https://app.studipod.com/partners?tab=requests');
  });
});
