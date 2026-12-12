import { beforeEach, describe, expect, it } from 'vitest';

import { phoneHeaderForPath } from '@/features/app-shell/lib/page-header';
import { passwordErrors } from '@/features/settings/components/dialogs/change-password-dialog';
import { exportFileName } from '@/features/settings/components/sections/download-data';
import { formatWith } from '@/features/settings/components/sections/language-settings';
import { photoProblem } from '@/features/settings/components/sections/profile-photo';
import {
  ARTICLE_META,
  articlesIn,
  HELP_ARTICLES,
  isHelpArticle,
  searchArticles,
  searchHref,
} from '@/features/settings/lib/help-articles';
import {
  clockIn,
  findCountry,
  findRegion,
  formatDay,
  gmtOffset,
  hasDaylightSaving,
  isoDay,
  parseSettingsPreview,
  PHOTO_MAX_BYTES,
  professionsFor,
  timezonesOf,
} from '@/features/settings/lib/sample-settings';
import {
  activeMenuItem,
  isTermsDocument,
  sectionForSlug,
  SETTINGS_SECTIONS,
  settingsHref,
  termsDocumentHref,
} from '@/features/settings/lib/sections';
import { INITIAL_SETTINGS, useSettingsStore } from '@/features/settings/lib/settings-store';
import { messages } from '@/i18n/messages';

beforeEach(() => {
  useSettingsStore.getState().reset();
});

describe('settings sections', () => {
  it('maps every section to a URL and back', () => {
    for (const section of SETTINGS_SECTIONS) {
      const slug = settingsHref(section).split('/').at(-1)!;
      expect(sectionForSlug(slug)).toBe(section);
    }
    expect(settingsHref('personal')).toBe('/settings/personal-information');
    expect(sectionForSlug('nope')).toBeNull();
  });

  it('highlights the right menu entry for a path', () => {
    expect(activeMenuItem('/settings')).toBe('personal');
    expect(activeMenuItem('/settings/blocked-users')).toBe('blocked');
    expect(activeMenuItem('/settings/terms/privacy')).toBe('terms');
    expect(activeMenuItem('/help/articles/video-pause')).toBe('help');
  });

  it('only accepts known legal documents', () => {
    expect(isTermsDocument('privacy')).toBe(true);
    expect(isTermsDocument('secret')).toBe(false);
    expect(termsDocumentHref('cookies')).toBe('/settings/terms/cookies');
  });

  it('falls back to the default preview for unknown values', () => {
    expect(parseSettingsPreview('error')).toBe('error');
    expect(parseSettingsPreview(['ready'])).toBe('ready');
    expect(parseSettingsPreview('nonsense')).toBe('default');
    expect(parseSettingsPreview(undefined)).toBe('default');
  });
});

describe('phone top bar for Settings and Help', () => {
  it('keeps the tab bar on the lists and pushes every page under them', () => {
    expect(phoneHeaderForPath('/settings')).toEqual({ backHref: '/home', hasTabBar: true });
    expect(phoneHeaderForPath('/help')).toEqual({ backHref: '/home', hasTabBar: true });
    expect(phoneHeaderForPath('/settings/profile')).toEqual({
      backHref: '/settings',
      hasTabBar: false,
    });
    expect(phoneHeaderForPath('/settings/terms/privacy')).toEqual({
      backHref: '/settings/terms',
      hasTabBar: false,
    });
    expect(phoneHeaderForPath('/help/contact')).toEqual({ backHref: '/help', hasTabBar: false });
  });
});

describe('location and time', () => {
  const winter = new Date(Date.UTC(2026, 11, 5, 16, 45));

  it('reads offsets and daylight saving from the region’s timezone', () => {
    expect(gmtOffset('Europe/London', winter)).toBe('GMT+0');
    expect(gmtOffset('Africa/Lagos', winter)).toBe('GMT+1');
    expect(hasDaylightSaving('Europe/London', 2026)).toBe(true);
    expect(hasDaylightSaving('Africa/Accra', 2026)).toBe(false);
    expect(clockIn('Europe/London', winter)).toBe('16:45');
  });

  it('counts distinct timezones per country', () => {
    expect(timezonesOf(findCountry('GB'))).toEqual(['Europe/London']);
    expect(timezonesOf(findCountry('US')).length).toBe(6);
    expect(findRegion(findCountry('GH'), 'unknown').name).toBe('Greater Accra');
  });

  it('formats days without commas, as in the design', () => {
    const day = new Date(2026, 10, 26);
    expect(formatDay(day)).toBe('Thu 26 Nov');
    expect(formatDay(day, { withYear: true, withWeekday: false })).toBe('26 Nov 2026');
    expect(isoDay(day)).toBe('2026-11-26');
    expect(formatDay(new Date(2027, 8, 15), { withYear: true, withWeekday: false })).toBe(
      '15 Sep 2027',
    );
    expect(formatWith('numeric', day)).toBe('26/11/2026');
    expect(formatWith('iso', day)).toBe('2026-11-26');
  });
});

describe('form rules', () => {
  it('only lists professions from the chosen category', () => {
    expect(professionsFor('tech').every((entry) => entry.categoryId === 'tech')).toBe(true);
    expect(professionsFor('tech').map((entry) => entry.label)).toContain('Software engineer');
  });

  it('checks new passwords', () => {
    expect(passwordErrors({ current: '', next: 'short', confirm: 'x' })).toEqual({
      current: 'currentRequired',
      next: 'tooShort',
      confirm: 'mismatch',
    });
    expect(
      passwordErrors({ current: 'same-password', next: 'same-password', confirm: 'same-password' })
        .next,
    ).toBe('reused');
    expect(
      passwordErrors({ current: 'old', next: 'a-long-new-one', confirm: 'a-long-new-one' }),
    ).toEqual({
      current: null,
      next: null,
      confirm: null,
    });
  });

  it('accepts only JPG or PNG images up to 5 MB', () => {
    expect(photoProblem({ type: 'image/png', size: 1000 })).toBeNull();
    expect(photoProblem({ type: 'image/gif', size: 1000 })).toBe('type');
    expect(photoProblem({ type: 'image/jpeg', size: PHOTO_MAX_BYTES + 1 })).toBe('size');
  });

  it('names the export file after the candidate', () => {
    expect(exportFileName('Daniel Ubani')).toBe('studipod-data-daniel-ubani.zip');
    expect(exportFileName('  ')).toBe('studipod-data.zip');
  });
});

describe('help articles', () => {
  const textOf = (id: (typeof HELP_ARTICLES)[number]) => {
    const article = messages.Help.articles[id];
    return { title: article.title, summary: article.summary, sections: article.sections };
  };

  it('has text, a topic and three related articles for every article', () => {
    for (const id of HELP_ARTICLES) {
      expect(textOf(id).sections.length).toBeGreaterThan(0);
      expect(ARTICLE_META[id].related).toHaveLength(3);
      expect(ARTICLE_META[id].related.every(isHelpArticle)).toBe(true);
    }
  });

  it('finds articles matching every word, in catalogue order', () => {
    expect(searchArticles('video minutes', textOf)).toEqual([
      'video-pause',
      'check-video-minutes',
      'free-vs-plus',
    ]);
    expect(searchArticles('zzz', textOf)).toEqual([]);
    expect(searchArticles('   ', textOf)).toEqual([]);
  });

  it('lists topics as in the design and builds search links', () => {
    expect(articlesIn('billing')).toEqual(['free-vs-plus', 'get-invoice']);
    expect(articlesIn('billing', { listedOnly: false })).toContain('check-video-minutes');
    expect(searchHref(' video minutes ')).toBe('/help?q=video%20minutes');
    expect(searchHref('')).toBe('/help');
  });
});

describe('settings store', () => {
  it('updates one slice with new objects and leaves the rest alone', () => {
    const before = useSettingsStore.getState();
    before.update('privacy', { showOnline: false });
    const after = useSettingsStore.getState();
    expect(after.privacy.showOnline).toBe(false);
    expect(after.privacy).not.toBe(before.privacy);
    expect(before.privacy.showOnline).toBe(true);
    expect(after.profile).toBe(before.profile);
  });

  it('takes the signed-in name and email once', () => {
    const { seedFromSession } = useSettingsStore.getState();
    seedFromSession({ firstName: 'Ada', lastName: 'Obi', email: 'ada@example.com' });
    seedFromSession({ firstName: 'Later', lastName: 'Call', email: 'later@example.com' });
    expect(useSettingsStore.getState().personal).toMatchObject({
      firstName: 'Ada',
      lastName: 'Obi',
      email: 'ada@example.com',
    });
  });

  it('resets to the sample', () => {
    useSettingsStore.getState().update('connected', { google: true });
    useSettingsStore.getState().reset();
    expect(useSettingsStore.getState().connected).toEqual(INITIAL_SETTINGS.connected);
  });
});
