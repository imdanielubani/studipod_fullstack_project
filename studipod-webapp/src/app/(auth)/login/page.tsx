import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { GuestOnly } from '@/features/authentication/components/guest-only';
import { LogInForm } from '@/features/authentication/components/log-in-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Auth.LogIn');
  return { title: t('metaTitle') };
}

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? null;

/** `?reason=session-expired|signed-out` and `?next=/path` (same-site paths only). */
export default async function Page({ searchParams }: PageProps) {
  const params = await searchParams;
  const reason = first(params.reason);
  return (
    <GuestOnly>
      <LogInForm key={reason ?? 'default'} reason={reason} next={first(params.next)} />
    </GuestOnly>
  );
}
