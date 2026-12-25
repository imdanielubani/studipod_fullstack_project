import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useSessionStore } from '@/features/authentication/session/session-store';
import { ApiError } from '@/services/http/api-error';

import type * as UsersApiModule from '../../api';
import type { UserProfile, UsersApi } from '../../api/contract';
import { UserProfilePage } from './user-profile-page';

const api = {
  listUsers: vi.fn<UsersApi['listUsers']>(),
  filterOptions: vi.fn<UsersApi['filterOptions']>(),
  deactivationRequests: vi.fn<UsersApi['deactivationRequests']>(),
  getUser: vi.fn<UsersApi['getUser']>(),
  startAction: vi.fn<UsersApi['startAction']>(),
  resendCode: vi.fn<UsersApi['resendCode']>(),
  confirmAction: vi.fn<UsersApi['confirmAction']>(),
  hideContact: vi.fn<UsersApi['hideContact']>(),
  declineDeactivation: vi.fn<UsersApi['declineDeactivation']>(),
  changePlan: vi.fn<UsersApi['changePlan']>(),
};
vi.mock('../../api', async (importOriginal) => ({
  ...(await importOriginal<typeof UsersApiModule>()),
  loadUsersApi: () => Promise.resolve(api),
}));
vi.mock('@/features/matching-management/api/index', async (importOriginal) => {
  const { createMockMatchingApi } =
    await import('@/features/matching-management/api/mock-matching-api');
  return {
    ...(await importOriginal<object>()),
    loadMatchingApi: () => Promise.resolve(createMockMatchingApi({ latencyMs: 0 })),
  };
});

const USER_ID = '0193a1b2-c3d4-7e5f-8a9b-00002f81c0aa';

function buildProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: USER_ID,
    reference: 'usr_2f81c0aa',
    firstName: 'Chiamaka',
    name: 'Chiamaka Eze',
    initials: 'CE',
    photoUrl: null,
    status: 'active',
    joinedAt: '2025-08-14T10:00:00.000Z',
    lastActiveAt: null,
    isOnline: true,
    plan: 'free',
    about: {
      country: { code: 'NG', name: 'Nigeria' },
      timezone: 'Africa/Lagos',
      languages: ['English', 'Igbo'],
      profession: 'Nurse or midwife',
      educationLevel: 'Bachelor’s degree',
      studyTimes: ['morning'],
      region: 'Lagos',
      aboutYou: 'Nurse in Lagos.\nHappy to run mock questions.',
      sessionMinutes: 75,
      partnerLevel: 'any',
    },
    contact: { maskedEmail: 'c•••@g•••.com', maskedPhone: null, shown: null },
    account: {
      emailConfirmedAt: '2025-08-14T10:05:00.000Z',
      signIn: ['password'],
      openSessions: 1,
      twoStep: { enabled: false, enabledAt: null, recoveryCodesLeft: 0 },
      pendingEmailChange: null,
      linkedAccounts: [],
      dataExports: [],
    },
    restriction: null,
    exams: [
      {
        examId: 'ielts-academic',
        name: 'IELTS Academic',
        organisation: 'British Council',
        month: '2027-01',
        subjects: ['Writing', 'Speaking'],
        days: ['2027-01-16', '2027-01-17'],
        isCurrent: true,
      },
    ],
    activity: [
      {
        id: 'a1',
        kind: 'signed-in',
        at: '2026-11-20T08:55:00.000Z',
        title: 'Signed in',
        detail: 'Chrome on Windows · Lagos, NG',
      },
    ],
    support: [
      {
        id: 't1',
        reference: 'TCK-8851',
        subject: 'Video won’t load in my session',
        topic: 'video',
        status: 'open',
        createdAt: '2026-11-20T09:02:00.000Z',
      },
    ],
    ...overrides,
  };
}

const CHALLENGE = {
  challengeId: 'chl_1',
  maskedEmail: 'd••••@studipod.com',
  codeExpiresAt: '2099-01-01T00:10:00.000Z',
  resendAvailableAt: '2099-01-01T00:00:45.000Z',
};

function signInWith(permissions: string[]) {
  useSessionStore.setState({
    status: 'authenticated',
    administrator: {
      id: 'adm_1',
      email: 'daniel.ubani@studipod.com',
      firstName: 'Daniel',
      lastName: 'Ubani',
      roles: ['super-admin'],
      permissions,
    },
  });
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <UserProfilePage id={USER_ID} />
    </QueryClientProvider>,
  );
}

async function enterCode(dialog: HTMLElement, code: string) {
  const cells = within(dialog).getAllByRole('textbox');
  fireEvent.paste(cells[0] as HTMLElement, { clipboardData: { getData: () => code } });
}

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  api.filterOptions.mockResolvedValue({
    countries: [],
    exams: [],
    professions: [],
    educationLevels: [],
    blockReasons: [{ value: 'scam-or-fraud', label: 'Scam or fraud' }],
  });
  signInWith(['users.view', 'users.manage']);
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

describe('UserProfilePage', () => {
  it('shows the header, About, masked contact details and the account', async () => {
    api.getUser.mockResolvedValue(buildProfile());
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: 'Chiamaka Eze' })).toBeTruthy();
    expect(screen.getByText('usr_2f81c0aa · candidate since August 2025')).toBeTruthy();
    expect(screen.getByText('Online now')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Block' })).toBeTruthy();
    expect(screen.getByText('English, Igbo')).toBeTruthy();
    expect(screen.getByText('c•••@g•••.com')).toBeTruthy();
    expect(screen.getByText('Not added')).toBeTruthy();
    expect(screen.getByText('Masked to protect privacy.')).toBeTruthy();
    expect(screen.getByText('1 device')).toBeTruthy();
    expect(screen.getByText('Email and password')).toBeTruthy();
    expect(screen.queryByText('Email confirmed')).toBeNull();
  });

  it('shows the candidate’s profile photo in the header, or their initials without one', async () => {
    const photo = 'https://media.studipod.com/users/u1/photo-new.webp';
    api.getUser.mockResolvedValue(buildProfile({ photoUrl: photo }));
    const { container, unmount } = renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Chiamaka Eze' });
    const header = container.querySelector('header');
    expect(header?.querySelector(`img[src="${photo}"]`)).not.toBeNull();
    unmount();

    api.getUser.mockResolvedValue(buildProfile());
    const again = renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Chiamaka Eze' });
    const plain = again.container.querySelector('header');
    expect(plain?.querySelector('img[src^="https://media.studipod.com/"]')).toBeNull();
    expect(plain).toHaveTextContent('CE');
  });

  it('shows their region, About you and study preferences, read only', async () => {
    api.getUser.mockResolvedValue(buildProfile());
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Chiamaka Eze' });
    expect(screen.getByText('Lagos')).toBeTruthy();
    expect(screen.getByText('75 minutes')).toBeTruthy();
    expect(screen.getByText('Anyone preparing for their exam')).toBeTruthy();
    expect(screen.getByText(/Nurse in Lagos\./)).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: /About/ })).toBeNull();
  });

  it('says what they haven’t given yet', async () => {
    const profile = buildProfile();
    api.getUser.mockResolvedValue({
      ...profile,
      about: {
        ...profile.about,
        region: null,
        aboutYou: null,
        sessionMinutes: null,
        partnerLevel: null,
      },
    });
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Chiamaka Eze' });
    expect(screen.getByText('Not written yet')).toBeTruthy();
    expect(screen.getAllByText('Not given').length).toBeGreaterThanOrEqual(3);
  });

  it('hides the header action without users.manage', async () => {
    signInWith(['users.view']);
    api.getUser.mockResolvedValue(buildProfile());
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Chiamaka Eze' });
    expect(screen.queryByRole('button', { name: 'Block' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show details' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Change plan' })).toBeNull();
  });

  it('moves someone to Plus with a reason and no emailed code', async () => {
    api.getUser.mockResolvedValue(buildProfile());
    api.changePlan.mockResolvedValue({
      userId: 'u1',
      plan: 'plus',
      planUpdatedAt: '2026-12-13T10:00:00.000Z',
    });
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Chiamaka Eze' });
    expect(screen.getByText('Can join only')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Change plan' }));
    const dialog = screen.getByRole('dialog', { name: 'Change Chiamaka Eze’s plan?' });
    expect(within(dialog).getByRole('radio', { name: /^Plus/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(
      within(dialog).getByText('They can create study groups (up to 10 at a time)'),
    ).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Move to Plus' }));
    expect(await within(dialog).findByText('Enter a reason before you continue.')).toBeTruthy();
    expect(api.changePlan).not.toHaveBeenCalled();

    api.getUser.mockResolvedValue(buildProfile({ plan: 'plus' }));
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Reason/ }), {
      target: { value: 'Pilot group organiser' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move to Plus' }));
    await waitFor(() =>
      expect(api.changePlan).toHaveBeenCalledWith(expect.any(String), {
        plan: 'plus',
        reason: 'Pilot group organiser',
      }),
    );
    expect(await screen.findByText('Can create and join')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Change Chiamaka Eze’s plan?' })).toBeNull();
  });

  it('can’t move someone to the plan they already have', async () => {
    api.getUser.mockResolvedValue(buildProfile({ plan: 'plus' }));
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Chiamaka Eze' });
    fireEvent.click(screen.getByRole('button', { name: 'Change plan' }));
    const dialog = screen.getByRole('dialog', { name: 'Change Chiamaka Eze’s plan?' });
    fireEvent.click(within(dialog).getByRole('radio', { name: /^Plus/ }));
    expect(within(dialog).getByRole('button', { name: 'Move to Plus' })).toBeDisabled();
    expect(within(dialog).getByText(/They’re on Plus already/)).toBeTruthy();
  });

  it('switches between the views', async () => {
    api.getUser.mockResolvedValue(buildProfile());
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Chiamaka Eze' });

    fireEvent.click(screen.getByRole('tab', { name: 'Exams' }));
    expect(screen.getAllByText('IELTS Academic').length).toBeGreaterThan(0);
    expect(screen.getAllByText('16–17 Jan 2027').length).toBeGreaterThan(0);
    expect(screen.getByText('Showing 1 of 1 exam')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Activity' }));
    expect(screen.getByText('Private messages aren’t shown here')).toBeTruthy();
    expect(screen.getByText('Chrome on Windows · Lagos, NG')).toBeTruthy();

    expect(screen.queryByRole('tab', { name: 'Verification' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Matching' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Moderation' }));
    expect(screen.getByText('You can’t see their reports')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Support' }));
    expect(screen.getAllByText('TCK-8851').length).toBeGreaterThan(0);
    expect(screen.getByText('Showing 1 of 1 ticket')).toBeTruthy();
  });

  it('shows the Matching view to administrators with matching.view', async () => {
    signInWith(['users.view', 'matching.view']);
    api.getUser.mockResolvedValue(buildProfile());
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Chiamaka Eze' });

    const tabs = screen.getAllByRole('tab').map((tab) => tab.textContent);
    expect(tabs).toEqual(['Profile', 'Exams', 'Activity', 'Matching', 'Moderation', 'Support']);
    fireEvent.click(screen.getByRole('tab', { name: 'Matching' }));
    expect(await screen.findByText('People preparing for the same exam')).toBeTruthy();
  });

  it('shows the empty views for a new account', async () => {
    api.getUser.mockResolvedValue(buildProfile({ exams: [], activity: [], support: [] }));
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Chiamaka Eze' });

    fireEvent.click(screen.getByRole('tab', { name: 'Exams' }));
    expect(screen.getByText('No exams yet')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Activity' }));
    expect(screen.getByText('No activity yet')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Support' }));
    expect(screen.getByText('No tickets')).toBeTruthy();
  });

  it('shows contact details after a reason and the emailed code, then hides them', async () => {
    const until = new Date(Date.now() + 10 * 60_000).toISOString();
    api.getUser.mockResolvedValueOnce(buildProfile());
    api.startAction.mockResolvedValue(CHALLENGE);
    api.confirmAction.mockResolvedValue({
      action: 'show-contact',
      userId: USER_ID,
      contact: { email: 'chiamaka.eze@gmail.com', phone: null, until },
    });
    api.getUser.mockResolvedValue(
      buildProfile({
        contact: {
          maskedEmail: 'c•••@g•••.com',
          maskedPhone: null,
          shown: { email: 'chiamaka.eze@gmail.com', phone: null, until },
        },
      }),
    );
    api.hideContact.mockResolvedValue();
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Show details' }));
    const reasonStep = await screen.findByRole('dialog', { name: 'Show contact details?' });
    fireEvent.click(within(reasonStep).getByRole('button', { name: 'Continue' }));
    expect(within(reasonStep).getByText('Enter a reason before you continue.')).toBeTruthy();
    fireEvent.change(within(reasonStep).getByLabelText('Reason (required)'), {
      target: { value: 'Calling back about TCK-8851.' },
    });
    fireEvent.click(within(reasonStep).getByRole('button', { name: 'Continue' }));

    const codeStep = await screen.findByRole('dialog', { name: 'Enter the code we emailed you' });
    expect(api.startAction).toHaveBeenCalledWith(USER_ID, {
      action: 'show-contact',
      reason: 'Calling back about TCK-8851.',
    });
    await enterCode(codeStep, '502719');
    fireEvent.click(within(codeStep).getByRole('button', { name: 'Show details' }));

    expect(await screen.findByText('chiamaka.eze@gmail.com')).toBeTruthy();
    expect(api.confirmAction).toHaveBeenCalledWith('chl_1', '502719');
    expect(screen.getByText(/^Shown to you until \d{1,2}:\d\d [AP]M\.$/)).toBeTruthy();

    api.getUser.mockResolvedValue(buildProfile());
    fireEvent.click(screen.getByRole('button', { name: 'Hide details' }));
    await waitFor(() => expect(screen.getByText('c•••@g•••.com')).toBeTruthy());
    expect(api.hideContact).toHaveBeenCalledWith(USER_ID);
  });

  it('turns off two-step verification with a reason and the emailed code', async () => {
    const withTwoStep = buildProfile();
    api.getUser.mockResolvedValueOnce({
      ...withTwoStep,
      account: {
        ...withTwoStep.account,
        twoStep: { enabled: true, enabledAt: '2026-11-01T09:00:00.000Z', recoveryCodesLeft: 0 },
      },
    });
    api.startAction.mockResolvedValue(CHALLENGE);
    api.confirmAction.mockResolvedValue({ action: 'reset-two-step', userId: USER_ID });
    api.getUser.mockResolvedValue(buildProfile());
    renderPage();

    expect(await screen.findByText('On since 1 Nov 2026 · 0 recovery codes left')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Turn off two-step' }));
    const reasonStep = await screen.findByRole('dialog', {
      name: /^Turn off .+ two-step verification\?$/,
    });
    expect(within(reasonStep).getByText('Their recovery codes stop working')).toBeTruthy();
    fireEvent.change(within(reasonStep).getByLabelText('Reason (required)'), {
      target: { value: 'Lost phone and codes; checked on a video call.' },
    });
    fireEvent.click(within(reasonStep).getByRole('button', { name: 'Continue' }));

    const codeStep = await screen.findByRole('dialog', { name: 'Enter the code we emailed you' });
    expect(api.startAction).toHaveBeenCalledWith(USER_ID, {
      action: 'reset-two-step',
      reason: 'Lost phone and codes; checked on a video call.',
    });
    await enterCode(codeStep, '502719');
    fireEvent.click(within(codeStep).getByRole('button', { name: 'Turn off two-step' }));
    await waitFor(() => expect(api.confirmAction).toHaveBeenCalledWith('chl_1', '502719'));
    expect(await screen.findByText('Off')).toBeTruthy();
  });

  it('says when two-step is already off', async () => {
    const withTwoStep = buildProfile();
    api.getUser.mockResolvedValue({
      ...withTwoStep,
      account: {
        ...withTwoStep.account,
        twoStep: { enabled: true, enabledAt: null, recoveryCodesLeft: 3 },
      },
    });
    api.startAction.mockRejectedValue(
      new ApiError({ status: 409, code: 'TWO_STEP_NOT_ON', message: 'Already off.' }),
    );
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Turn off two-step' }));
    const reasonStep = await screen.findByRole('dialog', {
      name: /^Turn off .+ two-step verification\?$/,
    });
    fireEvent.change(within(reasonStep).getByLabelText('Reason (required)'), {
      target: { value: 'Lost phone.' },
    });
    fireEvent.click(within(reasonStep).getByRole('button', { name: 'Continue' }));
    expect(
      await within(reasonStep).findByText('Two-step verification is already off for this account.'),
    ).toBeTruthy();
  });

  it('says how many tries are left after a wrong code', async () => {
    api.getUser.mockResolvedValue(buildProfile());
    api.startAction.mockResolvedValue(CHALLENGE);
    api.confirmAction.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'CODE_INCORRECT',
        message: 'That code is incorrect.',
        meta: { attemptsRemaining: 4 },
      }),
    );
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Show details' }));
    const reasonStep = await screen.findByRole('dialog', { name: 'Show contact details?' });
    fireEvent.change(within(reasonStep).getByLabelText('Reason (required)'), {
      target: { value: 'Calling back.' },
    });
    fireEvent.click(within(reasonStep).getByRole('button', { name: 'Continue' }));
    const codeStep = await screen.findByRole('dialog', { name: 'Enter the code we emailed you' });
    await enterCode(codeStep, '111111');
    fireEvent.click(within(codeStep).getByRole('button', { name: 'Show details' }));

    expect(
      await within(codeStep).findByText(
        'That code is incorrect. 4 attempts left before your account is locked for 15 minutes.',
      ),
    ).toBeTruthy();
  });

  it('blocks from the header with a category, details and the code', async () => {
    api.getUser.mockResolvedValueOnce(buildProfile());
    api.startAction.mockResolvedValue(CHALLENGE);
    api.confirmAction.mockResolvedValue({ action: 'block', userId: USER_ID });
    api.getUser.mockResolvedValue(
      buildProfile({
        status: 'blocked',
        isOnline: false,
        restriction: {
          kind: 'blocked',
          at: '2026-11-08T10:00:00.000Z',
          reason: 'Scam or fraud',
          details: 'Asked other candidates for money (RPT-2057).',
          by: 'Daniel Ubani',
        },
      }),
    );
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Block' }));
    const reasonStep = await screen.findByRole('dialog', { name: 'Block Chiamaka Eze?' });
    fireEvent.click(within(reasonStep).getByRole('button', { name: 'Continue' }));
    expect(within(reasonStep).getByText('Add details before you continue.')).toBeTruthy();
    await waitFor(() =>
      expect(
        (within(reasonStep).getByLabelText('Reason category') as HTMLSelectElement).value,
      ).toBe('scam-or-fraud'),
    );
    fireEvent.change(within(reasonStep).getByLabelText('Details (required)'), {
      target: { value: 'Asked other candidates for money (RPT-2057).' },
    });
    fireEvent.click(within(reasonStep).getByRole('button', { name: 'Continue' }));

    const codeStep = await screen.findByRole('dialog', { name: 'Enter the code we emailed you' });
    expect(api.startAction).toHaveBeenCalledWith(USER_ID, {
      action: 'block',
      category: 'scam-or-fraud',
      reason: 'Asked other candidates for money (RPT-2057).',
    });
    await enterCode(codeStep, '502719');
    fireEvent.click(within(codeStep).getByRole('button', { name: 'Block user' }));

    expect(await screen.findByText('Blocked on 8 November by Daniel Ubani')).toBeTruthy();
    expect(
      screen.getByText(
        'Scam or fraud, Asked other candidates for money (RPT-2057). They can’t sign in or make a new account with this email.',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Unblock' })).toBeTruthy();
  });

  it('shows the suspension banner and Reactivate', async () => {
    api.getUser.mockResolvedValue(
      buildProfile({
        status: 'suspended',
        restriction: {
          kind: 'suspended',
          at: '2026-11-08T08:57:00.000Z',
          reason: 'Harassment',
          details: 'RPT-2041',
          by: null,
        },
      }),
    );
    renderPage();

    expect(await screen.findByText('Suspended automatically on 8 November')).toBeTruthy();
    expect(screen.getByText('Harassment, RPT-2041. Until reactivated.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reactivate' })).toBeTruthy();
  });

  it('says when the user doesn’t exist', async () => {
    api.getUser.mockRejectedValue(
      new ApiError({ status: 404, code: 'NOT_FOUND', message: 'That user doesn’t exist.' }),
    );
    renderPage();

    expect(await screen.findByText('We couldn’t find this user')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back to all users' }).getAttribute('href')).toBe(
      '/users',
    );
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  it('offers a retry with the reference when the profile can’t load', async () => {
    api.getUser.mockRejectedValueOnce(
      new ApiError({ status: 500, code: 'INTERNAL', message: 'Boom', requestId: 'err_u20b7' }),
    );
    api.getUser.mockResolvedValue(buildProfile());
    renderPage();

    expect(await screen.findByText('We couldn’t load this profile')).toBeTruthy();
    expect(
      screen.getByText(
        'Their account hasn’t changed. Try again. If it keeps happening, quote reference err_u20b7.',
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Chiamaka Eze' })).toBeTruthy();
  });
});
