'use client';

import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { notify } from '@/components/ui/toast';
import { TextAction } from '@/features/authentication/components/auth-parts';

import { loadOnboardingApi } from '../../api';

/**
 * Profession search found nothing (design: "No results"): a 13/24 paragraph and a
 * "Request “{query}”" text action that sends the request and confirms with a toast, so the
 * candidate can carry on meanwhile.
 */
export function ProfessionNoResults({ query }: { query: string }) {
  const t = useTranslations('Onboarding.Profession');
  const name = query.trim();

  const request = useMutation({
    mutationFn: async (professionName: string) =>
      (await loadOnboardingApi()).requestProfession({ name: professionName }),
    onSuccess: (_result, professionName) => {
      notify.success({
        id: 'profession-request',
        title: t('requestSentTitle'),
        description: t('requestSentBody', { name: professionName }),
        dismissLabel: t('dismiss'),
      });
    },
  });

  return (
    <div className="flex animate-fade-in flex-col items-start">
      <p className="text-body-sm leading-6 text-fg-secondary">{t('noResults', { query: name })}</p>
      <TextAction
        onClick={() => request.mutate(name)}
        disabled={request.isPending}
        className="text-body-sm leading-6 font-semibold"
      >
        {request.isPending ? t('requesting') : t('requestAction', { query: name })}
      </TextAction>
      {request.isError ? (
        <p role="alert" className="animate-fade-in text-caption text-danger-fg">
          {t('requestError')}
        </p>
      ) : null}
    </div>
  );
}
