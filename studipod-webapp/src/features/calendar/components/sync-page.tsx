'use client';

import { useTranslations } from 'next-intl';

import { PageIntro } from '@/components/layout/page-intro';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { cn } from '@/lib/utilities/cn';

import { useCalendarStore } from '../lib/calendar-store';
import { CALENDAR_ROUTES, HOME_TIMEZONE, SECOND_TIMEZONE } from '../lib/sample-calendar';
import { CALENDAR_CARD, CARD_TITLE } from './calendar-bits';
import { SyncSettingsPanel, useSyncFlow } from './sync-dialogs';

/**
 * Sync calendar (design "Mobile / Calendar, sync"): Google Calendar's status and switches,
 * and your timezone with the second one. Phones open it from Calendar; it works the same on
 * wider screens.
 */
export function SyncPage() {
  const t = useTranslations('Calendar');
  const sync = useCalendarStore((state) => state.sync);
  const isSecondOn = useCalendarStore((state) => state.showSecondTimezone);
  const setSecond = useCalendarStore((state) => state.setShowSecondTimezone);
  const flow = useSyncFlow();
  usePhonePageHeader({
    title: t('syncPanel.title'),
    backHref: CALENDAR_ROUTES.calendar,
    hasTabBar: false,
  });

  return (
    <div className="flex max-w-[560px] min-w-0 flex-col gap-4 md:gap-6">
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
            <Button size="md" onClick={flow.openConnect} className="max-md:h-12">
              {t('syncCard.connect')}
            </Button>
          </section>
        ) : (
          <SyncSettingsPanel isCard onReconnect={flow.openConnect} />
        )}
        <section className={cn(CALENDAR_CARD, 'flex flex-col gap-3 p-4')}>
          <p className="text-body-md font-medium text-fg">
            {t('timezone.current', { name: HOME_TIMEZONE.name, offset: HOME_TIMEZONE.offset })}
          </p>
          <Switch
            label={
              isSecondOn
                ? t('timezone.showing', {
                    city: SECOND_TIMEZONE.city,
                    offset: SECOND_TIMEZONE.offset,
                  })
                : t('timezone.show')
            }
            checked={isSecondOn}
            onChange={setSecond}
          />
        </section>
      </div>
      {flow.dialogs}
    </div>
  );
}
