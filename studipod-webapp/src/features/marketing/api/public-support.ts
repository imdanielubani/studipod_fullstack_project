'use client';

import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

import { getApiBaseUrl } from '@/config/env';
import { apiRequest } from '@/lib/api/http-client';

/** No sign-in needed: the support address candidate emails show. */
export const PUBLIC_SUPPORT_ENDPOINT = '/support/contact/public';

const schema = z.object({ supportEmail: z.string() });

/** The support email for visitors; null when the API isn't set up or hides it. */
export async function fetchPublicSupportEmail(): Promise<string | null> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) return null;
  const { supportEmail } = await apiRequest(baseUrl, PUBLIC_SUPPORT_ENDPOINT, { schema });
  return supportEmail.trim() || null;
}

export function usePublicSupportEmail() {
  return useQuery({
    queryKey: ['public-support-email'],
    queryFn: fetchPublicSupportEmail,
    staleTime: 10 * 60_000,
    retry: 1,
  });
}
