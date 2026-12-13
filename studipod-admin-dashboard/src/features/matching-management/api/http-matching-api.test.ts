import { describe, expect, it, vi } from 'vitest';

import type { HttpClient } from '@/services/http/http-client';

import { settingsSchema } from './contract';
import { createHttpMatchingApi } from './http-matching-api';
import { DEFAULT_SETTINGS } from './mock-matching-api';

function setup() {
  const request = vi.fn();
  const requestText = vi.fn();
  const api = createHttpMatchingApi({ request, requestText } as unknown as HttpClient);
  return { api, request, requestText };
}

describe('createHttpMatchingApi', () => {
  it('reads and saves the rules on the settings endpoint', async () => {
    const { api, request } = setup();
    request.mockResolvedValue({});
    await api.getSettings();
    await api.saveSettings(DEFAULT_SETTINGS);
    expect(request.mock.calls[0]?.[0]).toBe('admin/matching/settings');
    expect(request.mock.calls[1]?.[0]).toBe('admin/matching/settings');
    expect(request.mock.calls[1]?.[1]).toMatchObject({
      method: 'PUT',
      authenticated: true,
      body: DEFAULT_SETTINGS,
    });
  });

  it('drops the removed Discover defaults if an older API still sends them', () => {
    const parsed = settingsSchema.parse({
      ...DEFAULT_SETTINGS,
      discoverDefaults: { matchSchedule: true, timezone: 'near', onlyMyCountry: true },
    });
    expect(parsed).toEqual(DEFAULT_SETTINGS);
    expect(parsed).not.toHaveProperty('discoverDefaults');
  });

  it('sends the draft rules with a check', async () => {
    const { api, request } = setup();
    request.mockResolvedValue({});
    await api.check({ firstUserId: 'a', secondUserId: 'b', settings: DEFAULT_SETTINGS });
    expect(request).toHaveBeenCalledWith(
      'admin/matching/check',
      expect.objectContaining({
        method: 'POST',
        body: { firstUserId: 'a', secondUserId: 'b', settings: DEFAULT_SETTINGS },
      }),
    );
  });

  it('builds the activity, log and export addresses', async () => {
    const { api, request, requestText } = setup();
    request.mockResolvedValue({});
    requestText.mockResolvedValue('csv');
    await api.getActivity({ period: '7d' });
    await api.getActivity({ period: 'custom', from: '2026-11-01', to: '2026-11-30' });
    await api.listRequests({ status: 'pending', examId: 'final-frca', search: ' Sarah ', page: 2 });
    await expect(api.exportRequests({ status: null, examId: null, search: 'Chidi' })).resolves.toBe(
      'csv',
    );
    expect(request.mock.calls[0]?.[0]).toBe('admin/matching/activity?period=7d');
    expect(request.mock.calls[1]?.[0]).toBe(
      'admin/matching/activity?period=custom&from=2026-11-01&to=2026-11-30',
    );
    expect(request.mock.calls[2]?.[0]).toBe(
      'admin/matching/requests?status=pending&examId=final-frca&q=Sarah&page=2&pageSize=10',
    );
    expect(requestText).toHaveBeenCalledWith('admin/matching/requests/export?q=Chidi', {
      authenticated: true,
    });
  });

  it('reads a user’s matching and searches candidates through the users list', async () => {
    const { api, request } = setup();
    request.mockResolvedValueOnce({});
    await api.getUserMatching('usr 1');
    expect(request.mock.calls[0]?.[0]).toBe('admin/users/usr%201/matching');

    request.mockResolvedValueOnce({
      items: [
        {
          id: 'u1',
          reference: 'usr_1',
          name: 'Sarah Okafor',
          initials: 'SO',
          maskedEmail: 's•••@o•••.com',
          profession: 'Medical doctor',
          educationLevel: null,
          country: { code: 'GB', name: 'United Kingdom' },
          plan: 'free',
          status: 'active',
          lastActiveAt: null,
          isOnline: false,
        },
      ],
    });
    const options = await api.searchCandidates('sarah');
    expect(request.mock.calls[1]?.[0]).toBe('admin/users?search=sarah');
    expect(options).toEqual([
      {
        id: 'u1',
        name: 'Sarah Okafor',
        initials: 'SO',
        maskedEmail: 's•••@o•••.com',
        profession: 'Medical doctor',
        country: 'United Kingdom',
      },
    ]);
  });
});
