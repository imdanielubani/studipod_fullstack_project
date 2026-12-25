import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../api';
import type { ModerationApi } from '../api/contract';
import { createMockModerationApi } from '@tests/fixtures/moderation-management/mock-moderation-api';
import { personAt } from '@tests/fixtures/moderation-management/mock-moderation-data';
import { UserModerationTab } from './user-moderation-tab';

let api: ModerationApi;
vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadModerationApi: () => Promise.resolve(api),
}));

beforeEach(() => {
  api = createMockModerationApi({ latencyMs: 0 });
  signInWith(['users.view', 'moderation.view']);
});

describe('UserModerationTab', () => {
  it('lists reports about the person and the decisions, without who reported them', async () => {
    // Yuki Kato: one open report and a 7-day messaging restriction.
    renderWithQueries(<UserModerationTab userId={personAt(9).id} />);
    expect(await screen.findByText('RPT-2057')).toBeTruthy();
    expect(screen.getByText('RPT-2051')).toBeTruthy();
    expect(screen.getByText(/Can’t send messages until/)).toBeTruthy();
    expect(screen.getByText('Restricted, 7 days')).toBeTruthy();
    expect(screen.getByText('People who reported them aren’t shown.')).toBeTruthy();
  });

  it('says when no one has reported them', async () => {
    renderWithQueries(<UserModerationTab userId="usr_nobody" />);
    expect(await screen.findByText('No reports')).toBeTruthy();
  });

  it('needs moderation.view', () => {
    signInWith(['users.view']);
    renderWithQueries(<UserModerationTab userId={personAt(9).id} />);
    expect(screen.getByText('You can’t see their reports')).toBeTruthy();
  });
});
