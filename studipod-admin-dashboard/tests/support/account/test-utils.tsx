import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';

import type { AccountProfile, AccountSession, SignInEvent } from '@/features/account/api/contract';

export function renderWithQueries(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const NOW = Date.now();
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString();
const DAY = 24 * 60 * 60_000;

export function buildProfile(overrides: Partial<AccountProfile> = {}): AccountProfile {
  return {
    id: 'adm_01HV3QK9',
    email: 'daniel.ubani@studipod.com',
    firstName: 'Daniel',
    lastName: 'Ubani',
    displayName: 'Daniel Ubani',
    jobTitle: 'Platform Lead',
    phoneMasked: '+234 803 ••• 4214',
    status: 'ACTIVE',
    roles: ['super-admin'],
    permissionCount: 52,
    sensitivePermissionCount: 9,
    memberSince: '2026-01-12T09:30:00.000Z',
    timeZone: 'Africa/Lagos',
    lastSignIn: { at: iso(2 * 60 * 60_000), location: 'Lagos' },
    password: { lastChangedAt: iso(42 * DAY), maxAgeDays: 90 },
    ...overrides,
  };
}

export const SESSIONS: AccountSession[] = [
  {
    id: 'ses_current',
    device: { label: 'Chrome on Windows 11', kind: 'DESKTOP' },
    location: 'Lagos, NG',
    ipMasked: '102.89.•••.14',
    lastActiveAt: iso(0),
    isCurrent: true,
  },
  {
    id: 'ses_iphone',
    device: { label: 'Safari on iPhone 15', kind: 'MOBILE' },
    location: 'Lagos, NG',
    ipMasked: '197.210.•••.22',
    lastActiveAt: iso(2 * 60 * 60_000),
    isCurrent: false,
  },
];

export const ACTIVITY: SignInEvent[] = [
  {
    id: 'evt_ok',
    type: 'SIGN_IN_SUCCEEDED',
    at: iso(60 * 60_000),
    deviceLabel: 'Chrome on Windows 11',
    location: 'Lagos, NG',
    ipMasked: null,
    failureReason: null,
    otherSessionsSignedOut: null,
    reportedAt: null,
  },
  {
    id: 'evt_failed',
    type: 'SIGN_IN_FAILED',
    at: iso(DAY),
    deviceLabel: null,
    location: 'Ibadan, NG',
    ipMasked: '41.58.•••.7',
    failureReason: 'WRONG_PASSWORD',
    otherSessionsSignedOut: null,
    reportedAt: null,
  },
];
