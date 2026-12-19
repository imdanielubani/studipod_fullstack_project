import type { Metadata } from 'next';

import { AcceptInviteForm } from '@/features/administrator-management/components/accept-invite/accept-invite-form';

export const metadata: Metadata = {
  title: 'Set up your account',
  // The invitation token is in the URL: never send it to other origins.
  referrer: 'no-referrer',
};

type AcceptInvitePageProps = {
  searchParams: Promise<{ token?: string | string[] }>;
};

export default async function AcceptInvitePage({ searchParams }: AcceptInvitePageProps) {
  const { token } = await searchParams;
  const value = typeof token === 'string' && token.trim() ? token.trim() : null;
  return <AcceptInviteForm token={value} />;
}
