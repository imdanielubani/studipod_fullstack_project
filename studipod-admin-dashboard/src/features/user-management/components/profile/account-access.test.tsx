import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  MOCK_ACTION_CODE,
  createMockUsersApi,
} from '@tests/fixtures/user-management/mock-users-api';
import type { UserProfile } from '../../api/contract';
import {
  DataExportsCard,
  SignInCard,
  canResetTwoStep,
  canSignOutEverywhere,
  formatPendingEmail,
  formatTwoStep,
} from './account-access';

const NOW = '2026-12-15T10:00:00.000Z';

function profile(
  account: Partial<UserProfile['account']> = {},
  status: UserProfile['status'] = 'active',
) {
  return {
    status,
    account: {
      emailConfirmedAt: NOW,
      signIn: ['password', 'google'],
      openSessions: 3,
      twoStep: { enabled: true, enabledAt: NOW, recoveryCodesLeft: 9 },
      pendingEmailChange: {
        maskedEmail: 'c•••@y•••.com',
        requestedAt: NOW,
        expiresAt: '2026-12-16T10:00:00.000Z',
      },
      linkedAccounts: [
        { provider: 'google', maskedEmail: 'c•••@g•••.com', linkedAt: NOW, lastUsedAt: NOW },
      ],
      dataExports: [],
      ...account,
    },
  } as unknown as UserProfile;
}

describe('Sign-in and devices card', () => {
  it('shows devices, connected accounts (masked) and a waiting email change', () => {
    const onSignOut = vi.fn();
    render(
      <SignInCard
        profile={profile()}
        canManage
        onSignOutEverywhere={onSignOut}
        onResetTwoStep={vi.fn()}
      />,
    );
    expect(screen.getByText(/^3 devices signed in\./)).toBeTruthy();
    expect(screen.getByText(/Google · c•••@g•••\.com · since 15 Dec 2026/)).toBeTruthy();
    expect(screen.getByText('Waiting for c•••@y•••.com · link expires 16 Dec 2026')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out of all devices' }));
    expect(onSignOut).toHaveBeenCalled();
  });

  it('hides the action without users.manage or with nothing to sign out', () => {
    const { rerender } = render(
      <SignInCard
        profile={profile()}
        canManage={false}
        onSignOutEverywhere={vi.fn()}
        onResetTwoStep={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Sign out of all devices' })).toBeNull();
    rerender(
      <SignInCard
        profile={profile({ openSessions: 0 })}
        canManage
        onSignOutEverywhere={vi.fn()}
        onResetTwoStep={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Sign out of all devices' })).toBeNull();
  });

  it('shows two-step verification, with Turn off two-step for users.manage', () => {
    const onReset = vi.fn();
    const { rerender } = render(
      <SignInCard
        profile={profile()}
        canManage
        onSignOutEverywhere={vi.fn()}
        onResetTwoStep={onReset}
      />,
    );
    expect(screen.getByText('On since 15 Dec 2026 · 9 recovery codes left')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Turn off two-step' }));
    expect(onReset).toHaveBeenCalled();

    rerender(
      <SignInCard
        profile={profile()}
        canManage={false}
        onSignOutEverywhere={vi.fn()}
        onResetTwoStep={onReset}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Turn off two-step' })).toBeNull();
    rerender(
      <SignInCard
        profile={profile({ twoStep: { enabled: false, enabledAt: null, recoveryCodesLeft: 0 } })}
        canManage
        onSignOutEverywhere={vi.fn()}
        onResetTwoStep={onReset}
      />,
    );
    expect(screen.getByText('Off')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Turn off two-step' })).toBeNull();
  });

  it('knows when support can turn off two-step', () => {
    expect(canResetTwoStep(profile())).toBe(true);
    expect(canResetTwoStep(profile({}, 'blocked'))).toBe(true);
    expect(canResetTwoStep(profile({}, 'deactivated'))).toBe(false);
    expect(
      canResetTwoStep(
        profile({ twoStep: { enabled: false, enabledAt: null, recoveryCodesLeft: 0 } }),
      ),
    ).toBe(false);
    expect(formatTwoStep({ enabled: true, enabledAt: null, recoveryCodesLeft: 1 })).toBe(
      'On · 1 recovery code left',
    );
  });

  it('knows when signing out makes sense', () => {
    expect(canSignOutEverywhere(profile())).toBe(true);
    expect(canSignOutEverywhere(profile({}, 'blocked'))).toBe(false);
    expect(canSignOutEverywhere(profile({ openSessions: 0 }))).toBe(false);
    expect(formatPendingEmail(null)).toBe('None');
  });
});

describe('Data requests card', () => {
  it('lists requests newest first with their status', () => {
    render(
      <DataExportsCard
        exports={[
          {
            id: 'e2',
            status: 'ready',
            requestedAt: NOW,
            readyAt: NOW,
            expiresAt: '2026-12-22T10:00:00.000Z',
          },
          { id: 'e1', status: 'expired', requestedAt: NOW, readyAt: NOW, expiresAt: NOW },
        ]}
      />,
    );
    expect(screen.getByText('Ready')).toBeTruthy();
    expect(screen.getByText('Expired')).toBeTruthy();
    expect(screen.getByText('Link works until 22 Dec 2026')).toBeTruthy();
  });

  it('says when they never asked', () => {
    render(<DataExportsCard exports={[]} />);
    expect(screen.getByText('They haven’t asked for their data.')).toBeTruthy();
  });
});

describe('mock users API', () => {
  it('signs someone out of every device with a reason and the code', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const api = createMockUsersApi();
      const settle = <T,>(promise: Promise<T>) => {
        void vi.runAllTimersAsync();
        return promise;
      };
      const { items } = await settle(
        api.listUsers({
          tab: 'all',
          search: '',
          filters: {
            country: null,
            exam: null,
            plan: null,
            status: null,
            profession: null,
            educationLevel: null,
          },
          page: 1,
        }),
      );
      const first = items[0]!;
      const before = await settle(api.getUser(first.id));
      expect(before.account.openSessions).toBeGreaterThan(0);
      const challenge = await settle(
        api.startAction(first.id, { action: 'sign-out-everywhere', reason: 'Lost phone' }),
      );
      const result = await settle(api.confirmAction(challenge.challengeId, MOCK_ACTION_CODE));
      expect(result).toMatchObject({ action: 'sign-out-everywhere' });
      expect(result.sessionsEnded).toBe(before.account.openSessions);
      expect((await settle(api.getUser(first.id))).account.openSessions).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('turns off two-step verification with a reason and the code, once', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const api = createMockUsersApi();
      const settle = <T,>(promise: Promise<T>) => {
        void vi.runAllTimersAsync();
        return promise;
      };
      const { items } = await settle(
        api.listUsers({
          tab: 'all',
          search: '',
          filters: {
            country: null,
            exam: null,
            plan: null,
            status: null,
            profession: null,
            educationLevel: null,
          },
          page: 1,
        }),
      );
      const profiles = await Promise.all(items.map((item) => settle(api.getUser(item.id))));
      const withTwoStep = profiles.find(
        (user) => user.account.twoStep.enabled && user.status === 'active',
      )!;
      const challenge = await settle(
        api.startAction(withTwoStep.id, { action: 'reset-two-step', reason: 'Lost phone' }),
      );
      const result = await settle(api.confirmAction(challenge.challengeId, MOCK_ACTION_CODE));
      expect(result).toMatchObject({ action: 'reset-two-step' });
      expect((await settle(api.getUser(withTwoStep.id))).account.twoStep.enabled).toBe(false);
      await expect(
        settle(api.startAction(withTwoStep.id, { action: 'reset-two-step', reason: 'Again' })),
      ).rejects.toMatchObject({ code: 'TWO_STEP_NOT_ON' });
    } finally {
      vi.useRealTimers();
    }
  });
});
