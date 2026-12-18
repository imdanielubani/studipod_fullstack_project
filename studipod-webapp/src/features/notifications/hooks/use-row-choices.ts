'use client';

import { useTranslations } from 'next-intl';

import { notify } from '@/components/ui/toast';

import {
  savedGroupOf,
  shownChoices,
  useNotificationRows,
  type Channel,
  type NotificationRow,
} from '../lib/notification-rows';
import { usePreferences, useUpdatePreferences } from './use-notifications';

/** The "Changes saved" toast every choice on Settings › Notifications shows. */
export function useSavedToast() {
  const t = useTranslations('Notifications.Preferences');
  return () =>
    notify.success({
      id: 'notification-settings-saved',
      title: t('savedTitle'),
      description: t('savedBody'),
      dismissLabel: t('dismiss'),
    });
}

/**
 * One row's choices and how to change them. Most rows keep their choices on this screen; a row
 * with `savesPush` saves its push switch to its group (the switch moves at once and moves back,
 * with an error toast, if the API refuses).
 */
export function useRowChoices(entry: NotificationRow) {
  const t = useTranslations('Notifications.Preferences');
  const local = useNotificationRows((state) => state.choices[entry.id]);
  const choose = useNotificationRows((state) => state.choose);
  const preferences = usePreferences().data;
  const update = useUpdatePreferences();
  const saved = useSavedToast();
  const savedGroup = savedGroupOf(entry, preferences);

  const set = (channel: Channel, isOn: boolean) => {
    if (channel === 'push' && savedGroup) {
      update.mutate(
        { groups: [{ group: savedGroup.group, push: isOn }] },
        {
          onSuccess: saved,
          onError: () =>
            notify.error({
              id: 'notification-settings-failed',
              title: t('saveFailedTitle'),
              description: t('saveFailedBody'),
              dismissLabel: t('dismiss'),
            }),
        },
      );
      return;
    }
    choose(entry.id, channel, isOn);
    saved();
  };

  return {
    choices: local ? shownChoices(entry, local, preferences) : undefined,
    set,
  };
}
