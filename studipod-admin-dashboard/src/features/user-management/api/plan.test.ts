import { describe, expect, it, vi } from 'vitest';

import { isApiError } from '@/services/http/api-error';
import type { HttpClient } from '@/services/http/http-client';

import { NO_FILTERS, planChangeSchema, USERS_ENDPOINTS, USERS_ERROR_CODES } from './contract';
import { createHttpUsersApi } from './http-users-api';
import { createMockUsersApi } from '@tests/fixtures/user-management/mock-users-api';

describe('plans in the contract', () => {
  it('accepts Free and Plus, and the plan change answer', () => {
    expect(
      planChangeSchema.safeParse({ userId: 'u1', plan: 'plus', planUpdatedAt: null }).success,
    ).toBe(true);
    expect(
      planChangeSchema.safeParse({ userId: 'u1', plan: 'pro', planUpdatedAt: null }).success,
    ).toBe(false);
    expect(USERS_ENDPOINTS.plan('u/1')).toBe('admin/users/u%2F1/plan');
  });

  it('sends PATCH with the plan and the reason', async () => {
    const request = vi.fn().mockResolvedValue({});
    const api = createHttpUsersApi({ request } as unknown as HttpClient);
    await api.changePlan('u1', { plan: 'plus', reason: 'Pilot' });
    expect(request).toHaveBeenCalledWith('admin/users/u1/plan', {
      method: 'PATCH',
      authenticated: true,
      body: { plan: 'plus', reason: 'Pilot' },
      schema: planChangeSchema,
    });
  });
});

describe('mock users API: plans', () => {
  it('seeds group owners on Plus, filters by plan and changes it with a reason', async () => {
    const api = createMockUsersApi();
    const plus = await api.listUsers({
      tab: 'all',
      search: '',
      filters: { ...NO_FILTERS, plan: 'plus' },
      page: 1,
    });
    expect(plus.total).toBeGreaterThan(0);
    expect(plus.items.every((user) => user.plan === 'plus')).toBe(true);

    const free = await api.listUsers({
      tab: 'all',
      search: '',
      filters: { ...NO_FILTERS, plan: 'free' },
      page: 1,
    });
    const someone = free.items[0]!;

    const error = await api.changePlan(someone.id, { plan: 'plus', reason: '  ' }).catch((e) => e);
    expect(isApiError(error) && error.code).toBe(USERS_ERROR_CODES.validation);

    const changed = await api.changePlan(someone.id, { plan: 'plus', reason: 'Pilot organiser' });
    expect(changed).toMatchObject({ userId: someone.id, plan: 'plus' });
    expect(changed.planUpdatedAt).not.toBeNull();
    expect((await api.getUser(someone.id)).plan).toBe('plus');

    const same = await api.changePlan(someone.id, { plan: 'plus', reason: 'Again' });
    expect(same.planUpdatedAt).toBe(changed.planUpdatedAt);
  }, 15_000);
});
