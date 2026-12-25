'use client';

import { useTranslations } from 'next-intl';

import { PageIntro } from '@/components/layout/page-intro';
import { Button } from '@/components/ui/button';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { CalendarReturnToast } from '@/features/settings/hooks/use-calendar-return';
import { cn } from '@/lib/utilities/cn';

import { useCalendarTimezones } from '../lib/use-calendar-timezones';
import { useGoogleSync } from '../lib/use-google-sync';
import { CALENDAR_ROUTES } from '../lib/sample-calendar';
import { CALENDAR_CARD, CARD_TITLE } from './calendar-bits';
import { SecondTimezoneControl } from './second-timezone';
import { SyncSettingsPanel, useSyncFlow } from './sync-dialogs';

/**
 * Sync calendar (design "Mobile / Calendar, sync"): Google Calendar's real status, and your
 * timezone with the second one (saved to the account with the API). Phones open it from Calendar; it works the same on wider
 * screens. Google sends people back here after connecting from Calendar.
 */
export function SyncPage() {
  const t = useTranslations('Calendar');
  const google = useGoogleSync();
  const sync = google.status;
  const zones = useCalendarTimezones();
  const flow = useSyncFlow();
  usePhonePageHeader({
    title: t('syncPanel.title'),
    backHref: CALENDAR_ROUTES.calendar,
    hasTabBar: false,
  });

  return (
    <div className="flex max-w-[560px] min-w-0 flex-col gap-4 md:gap-6">
      <CalendarReturnToast />
      <PageIntro title={t('syncPanel.title')} icon="refresh" />
      <div className="flex enter-stagger flex-col gap-4">
        {sync === 'off' ? (
          <section
            aria-labelledby="sync-promo"
            className={cn(
              CALENDAR_CARD,
              'flex flex-col gap-3 border-info-subtle bg-brand-soft p-4',
            )}
          >
            <h2 id="sync-promo" className={CARD_TITLE}>
              {t('syncCard.promoTitle')}
            </h2>
            <p className="text-body-sm text-fg-secondary">{t('syncCard.promoBody')}</p>
            {google.isAvailable ? (
              <Button size="md" onClick={flow.openConnect} className="max-md:h-12">
                {t('syncCard.connect')}
              </Button>
            ) : (
              <p className="text-body-sm font-medium text-fg-secondary">
                {t('syncCard.unavailable')}
              </p>
            )}
          </section>
        ) : (
          <SyncSettingsPanel
            isCard
            onReconnect={flow.openConnect}
            onDisconnect={flow.openDisconnect}
          />
        )}
        <section className={cn(CALENDAR_CARD, 'flex flex-col gap-3 p-4')}>
          <p className="text-body-md font-medium text-fg">
            {t('timezone.current', { name: zones.home.name, offset: zones.home.offset })}
          </p>
          <SecondTimezoneControl zones={zones} />
        </section>
      </div>
      {flow.dialogs}
    </div>
  );
}
