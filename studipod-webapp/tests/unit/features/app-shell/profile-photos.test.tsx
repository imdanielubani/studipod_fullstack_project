import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { toShareChats } from '@/features/feed/components/post/share-recipients';
import type { GroupDetail, GroupMember } from '@/features/groups/api/contract';
import { MembersSection } from '@/features/groups/components/group-sections';
import { ProfileDialog } from '@/features/matching/components/profile/profile-dialog';
import { PresenceAvatar } from '@/features/messaging/components/presence-avatar';
import { sampleConversationProfile } from '../../../support/fixtures/message-profiles';
import type { NotificationView } from '@/features/notifications/api/contract';
import { NotificationRow } from '@/features/notifications/components/notification-row';
import type { PartnerMatch } from '@/features/onboarding/api';
import { MatchList } from '@/features/onboarding/components/finish/match-list';
import { SessionCard } from '@/features/sessions/components/session-card';
import { personOf, registerPeople } from '@/features/sessions/lib/session-model';
import { seedSampleSessions, UPCOMING_SESSIONS } from '../../../support/fixtures/sessions';
import { toPerson } from '@/features/sessions/lib/session-mapper';
import { messages } from '@/i18n/messages';

import { conversationView, SARAH_PERSON } from '../messaging/message-fixtures';
import { SARAH } from '../sessions/session-fixtures';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/',
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));

// Profile photos wherever a person's avatar shows: the photo when they have one, their
// initials when they have none or it fails to load.
const PHOTO = 'https://media.example.com/candidates/u-1/photo-1.webp';

function renderWith(node: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {node}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const photosIn = (root: ParentNode) =>
  Array.from(root.querySelectorAll('img')).filter((image) => image.src === PHOTO);

describe('PresenceAvatar', () => {
  it('shows the photo and keeps the online dot', () => {
    const { container } = render(
      <PresenceAvatar initials="SK" tone="rose" photoUrl={PHOTO} size={44} presence="online" />,
    );
    const [image] = photosIn(container);
    expect(image?.getAttribute('alt')).toBe('');
    expect(container.querySelector('[data-presence="online"]')).toBeTruthy();
    expect(container.textContent).toBe('');
  });

  it('shows the initials without a photo, and when the photo fails', () => {
    const without = render(<PresenceAvatar initials="SK" tone="rose" size={36} presence={null} />);
    expect(without.container.querySelector('img')).toBeNull();
    expect(without.container.textContent).toBe('SK');
    without.unmount();

    const failing = render(
      <PresenceAvatar initials="SK" tone="rose" photoUrl={PHOTO} size={36} presence="offline" />,
    );
    const [image] = photosIn(failing.container);
    if (image) fireEvent.error(image);
    expect(failing.container.querySelector('img')).toBeNull();
    expect(failing.container.textContent).toBe('SK');
    expect(failing.container.querySelector('[data-presence="offline"]')).toBeTruthy();
  });
});

describe('View profile', () => {
  it("shows the person's large photo", () => {
    const profile = sampleConversationProfile('sarah');
    if (!profile) throw new Error('sample profile missing');
    renderWith(
      <ProfileDialog
        open
        profile={{ ...profile, photoUrl: PHOTO }}
        status="ready"
        onClose={vi.fn()}
        onConnect={vi.fn()}
      />,
    );
    const [image] = photosIn(document);
    expect(image?.className).toContain('size-24');
  });

  it('shows their initials without a photo', () => {
    const profile = sampleConversationProfile('sarah');
    if (!profile) throw new Error('sample profile missing');
    renderWith(
      <ProfileDialog open profile={profile} status="ready" onClose={vi.fn()} onConnect={vi.fn()} />,
    );
    expect(document.querySelector('img[src^="https://media"]')).toBeNull();
    expect(document.body.textContent).toContain('SK');
  });
});

describe('Sessions', () => {
  it("keeps the partner's photo from the API", () => {
    expect(toPerson({ ...SARAH, avatarUrl: PHOTO }).photoUrl).toBe(PHOTO);
    expect(toPerson(SARAH).photoUrl).toBeNull();
  });

  it("shows the partner's photo on the session card, else their initials", () => {
    seedSampleSessions();
    const session = UPCOMING_SESSIONS[0];
    if (!session) throw new Error('test session missing');
    const props = {
      session,
      isSelected: false,
      opensInPanel: true,
      isInCalendar: false,
      onSelect: vi.fn(),
      onAction: vi.fn(),
    };
    const before = renderWith(<SessionCard {...props} />);
    expect(photosIn(before.container)).toHaveLength(0);
    expect(before.container.textContent).toContain(personOf(session.partnerId).initials);
    before.unmount();

    registerPeople([{ ...personOf(session.partnerId), photoUrl: PHOTO }]);
    const after = renderWith(<SessionCard {...props} />);
    expect(photosIn(after.container).length).toBeGreaterThan(0);
  });
});

describe('Group members', () => {
  const member = (id: string, name: string, avatarUrl: string | null): GroupMember => ({
    id,
    fullName: name,
    firstName: name.split(' ')[0] ?? name,
    initials: name
      .split(' ')
      .map((part) => part.charAt(0))
      .join(''),
    avatarUrl,
    role: 'member',
    joinedAt: '2026-12-01T10:00:00.000Z',
    isMe: false,
  });

  it('shows each member with their photo or initials', () => {
    const group = {
      id: 'g-1',
      memberCount: 2,
      memberLimit: 20,
      members: [member('u-1', 'Amara Nwosu', PHOTO), member('u-2', 'Ben Turner', null)],
      can: {},
    } as unknown as GroupDetail;
    const { container } = renderWith(<MembersSection group={group} onAction={vi.fn()} />);
    const amara = container.querySelector('[data-member="u-1"]');
    const ben = container.querySelector('[data-member="u-2"]');
    expect(amara && photosIn(amara)).toHaveLength(1);
    expect(ben?.querySelector('img')).toBeNull();
    expect(ben?.textContent).toContain('BT');
  });
});

describe('Notifications', () => {
  const item = (avatarUrl: string | null): NotificationView => ({
    id: 'n-1',
    type: 'partner.request',
    title: 'Amara Nwosu wants to be your study partner',
    body: '',
    href: '/partners?tab=requests',
    isUnread: true,
    createdAt: '2026-12-12T09:00:00.000Z',
    actor: { id: 'u-1', name: 'Amara Nwosu', initials: 'AN', avatarUrl },
  });

  it("shows the person's photo, else their initials", () => {
    const now = Date.parse('2026-12-12T10:00:00.000Z');
    const withPhoto = renderWith(
      <NotificationRow item={item(PHOTO)} now={now} onOpen={vi.fn()} density="page" />,
    );
    expect(photosIn(withPhoto.container)).toHaveLength(1);
    withPhoto.unmount();

    const without = renderWith(
      <NotificationRow item={item(null)} now={now} onOpen={vi.fn()} density="page" />,
    );
    expect(without.container.querySelector('img')).toBeNull();
    expect(without.container.textContent).toContain('AN');
  });
});

describe('Feed share recipients', () => {
  it("keeps a partner's photo; groups have none", () => {
    const [partner] = toShareChats([
      conversationView({ partner: { ...SARAH_PERSON, avatarUrl: PHOTO } }),
    ]);
    expect(partner?.photoUrl).toBe(PHOTO);
    const [group] = toShareChats([
      conversationView({
        id: 'c-g',
        kind: 'group',
        partner: null,
        group: {
          id: 'g-1',
          name: 'Physics evenings',
          initials: 'PE',
          memberCount: 4,
          myRole: 'member',
          status: 'active',
        },
      }),
    ]);
    expect(group?.photoUrl).toBeNull();
  });
});

describe('Onboarding suggested partners', () => {
  const match = (id: string, displayName: string, photoUrl: string | null): PartnerMatch =>
    ({
      id,
      displayName,
      profession: 'Medical doctor',
      city: 'Leeds',
      availability: '',
      matchPercent: 90,
      photoUrl,
      matchKind: 'exact',
      examName: 'Final FRCA',
      categoryName: null,
      sharedExams: [],
    }) as PartnerMatch;

  it('shows their photo, else their initials', () => {
    const { container } = renderWith(
      <MatchList
        matches={[match('u-1', 'Amara Nwosu', PHOTO), match('u-2', 'Chidi Okafor', null)]}
      />,
    );
    expect(photosIn(container)).toHaveLength(1);
    expect(container.textContent).toContain('CO');
    const [image] = photosIn(container);
    if (image) fireEvent.error(image);
    expect(photosIn(container)).toHaveLength(0);
    expect(container.textContent).toContain('AN');
  });
});
