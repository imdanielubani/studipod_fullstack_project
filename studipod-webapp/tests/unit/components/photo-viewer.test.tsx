import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ViewablePhoto } from '@/components/ui/photo-viewer';
import { PersonHeader } from '@/features/feed/components/profile/person-header';
import { feedPerson } from '../../support/fixtures/feed/sample-feed';
import { ProfileDialog } from '@/features/matching/components/profile/profile-dialog';
import { sampleConversationProfile } from '../../support/fixtures/message-profiles';
import { ProfileHeader } from '@/features/profile/components/profile-header';
import type { OwnProfile } from '@/features/profile/components/use-own-profile-view';
import { messages } from '@/i18n/messages';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/profile',
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));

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

const OWN: OwnProfile = {
  name: 'Daniel Ubani',
  initials: 'DU',
  photoUrl: PHOTO,
  studyLine: 'Medical doctor · Final FRCA',
  bio: '',
  place: null,
  posts: 0,
  followers: 0,
  following: 0,
  about: [],
};

const viewer = (name: string) => screen.queryByRole('dialog', { name: `${name}'s profile photo` });

describe('ViewablePhoto', () => {
  it('opens the photo large, named after the person, and closes with the X', () => {
    renderWith(
      <ViewablePhoto photoUrl={PHOTO} name="Sarah Kelly">
        <span>SK</span>
      </ViewablePhoto>,
    );
    const trigger = screen.getByRole('button', { name: "View Sarah Kelly's profile photo" });
    expect(viewer('Sarah Kelly')).toBeNull();

    fireEvent.click(trigger);
    const dialog = viewer('Sarah Kelly');
    expect(dialog?.hasAttribute('open')).toBe(true);
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    const image = screen.getByRole('img', { name: "Sarah Kelly's profile photo" });
    expect(image.getAttribute('src')).toBe(PHOTO);
    const close = screen.getByRole('button', { name: 'Close photo' });
    expect(document.activeElement).toBe(close);
    expect(document.documentElement.style.overflow).toBe('hidden');

    fireEvent.click(close);
    expect(viewer('Sarah Kelly')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('closes on a click around the photo, but not on the photo itself', () => {
    renderWith(
      <ViewablePhoto photoUrl={PHOTO} name="Sarah Kelly">
        <span>SK</span>
      </ViewablePhoto>,
    );
    const trigger = screen.getByRole('button', { name: "View Sarah Kelly's profile photo" });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('img', { name: "Sarah Kelly's profile photo" }));
    expect(viewer('Sarah Kelly')).not.toBeNull();

    fireEvent.click(viewer('Sarah Kelly')!);
    expect(viewer('Sarah Kelly')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('closes with Escape', () => {
    renderWith(
      <ViewablePhoto photoUrl={PHOTO} name="Sarah Kelly">
        <span>SK</span>
      </ViewablePhoto>,
    );
    const trigger = screen.getByRole('button', { name: "View Sarah Kelly's profile photo" });
    fireEvent.click(trigger);
    fireEvent(viewer('Sarah Kelly')!, new Event('cancel', { cancelable: true }));
    expect(viewer('Sarah Kelly')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('opens nothing for initials only, or once the photo fails to load', () => {
    const without = renderWith(
      <ViewablePhoto photoUrl={null} name="Sarah Kelly">
        <span>SK</span>
      </ViewablePhoto>,
    );
    expect(screen.queryByRole('button')).toBeNull();
    without.unmount();

    renderWith(
      <ViewablePhoto photoUrl={PHOTO} name="Sarah Kelly">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={PHOTO} alt="" />
      </ViewablePhoto>,
    );
    fireEvent.error(document.querySelector('img')!);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('Profile photos open large', () => {
  it('on your own profile, on tablet and desktop and on phones', () => {
    renderWith(<ProfileHeader profile={OWN} onOpenList={vi.fn()} />);
    const triggers = screen.getAllByRole('button', { name: "View Daniel Ubani's profile photo" });
    expect(triggers).toHaveLength(2);

    fireEvent.click(triggers[1]!);
    expect(screen.getByRole('img', { name: "Daniel Ubani's profile photo" })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close photo' }));
    expect(viewer('Daniel Ubani')).toBeNull();
    expect(document.activeElement).toBe(triggers[1]);
  });

  it('not on your own profile without a photo', () => {
    renderWith(<ProfileHeader profile={{ ...OWN, photoUrl: null }} onOpenList={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /profile photo/ })).toBeNull();
  });

  it("on someone else's profile", () => {
    const person = { ...feedPerson('tunde-bakare'), photoUrl: PHOTO };
    const live = { hasNewReel: false, followedBy: [], othersYouKnow: 0 };
    renderWith(
      <PersonHeader
        person={person}
        isBlocked={false}
        onOpenList={vi.fn()}
        onUnfollow={vi.fn()}
        live={live}
      />,
    );
    const [trigger] = screen.getAllByRole('button', {
      name: `View ${person.name}'s profile photo`,
    });
    fireEvent.click(trigger!);
    expect(screen.getByRole('img', { name: `${person.name}'s profile photo` })).toBeTruthy();
    fireEvent(viewer(person.name)!, new Event('cancel', { cancelable: true }));
    expect(viewer(person.name)).toBeNull();
  });

  it("not on someone else's profile without a photo", () => {
    const person = { ...feedPerson('tunde-bakare'), photoUrl: null };
    const live = { hasNewReel: false, followedBy: [], othersYouKnow: 0 };
    renderWith(
      <PersonHeader
        person={person}
        isBlocked={false}
        onOpenList={vi.fn()}
        onUnfollow={vi.fn()}
        live={live}
      />,
    );
    expect(screen.queryByRole('button', { name: /profile photo/ })).toBeNull();
  });

  it('on a partner profile popup, where Escape closes only the photo', () => {
    const profile = sampleConversationProfile('sarah');
    if (!profile) throw new Error('sample profile missing');
    const onClose = vi.fn();
    renderWith(
      <ProfileDialog
        open
        profile={{ ...profile, photoUrl: PHOTO }}
        status="ready"
        onClose={onClose}
        onConnect={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: `View ${profile.name}'s profile photo` }));
    fireEvent(viewer(profile.name)!, new Event('cancel', { cancelable: true }));
    expect(viewer(profile.name)).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });
});
