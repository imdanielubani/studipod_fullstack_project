import { beforeEach, describe, expect, it } from 'vitest';

import { phoneHeaderForPath } from '@/features/app-shell/lib/page-header';
import { passwordErrors } from '@/features/settings/components/dialogs/change-password-dialog';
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
  menuItem,
  SETTINGS_MENU,
  isTermsDocument,
  sectionForSlug,
  SETTINGS_SECTIONS,
  settingsHref,
  termsDocumentHref,
} from '@/features/settings/lib/sections';
import { INITIAL_SETTINGS, useSettingsStore } from '@/features/settings/lib/settings-store';
import { messages } from '@/i18n/messages';
import { describeDevice } from '@/features/settings/components/home/home-data';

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
    // The Settings home is its own page, not one of the settings.
    expect(activeMenuItem('/settings')).toBeNull();
    expect(activeMenuItem('/settings/blocked-users')).toBe('blocked');
    expect(activeMenuItem('/settings/terms/privacy')).toBe('terms');
    expect(activeMenuItem('/help/articles/video-pause')).toBe('help');
  });

  it('groups every setting once, as the design does, with a colour each', () => {
    expect(SETTINGS_MENU.map((group) => group.id)).toEqual([
      'account',
      'preferences',
      'planData',
      'help',
    ]);
    const ids = SETTINGS_MENU.flatMap((group) => group.items.map((item) => item.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const section of SETTINGS_SECTIONS) expect(ids).toContain(section);
    expect(menuItem('notifications')).toMatchObject({ icon: 'bell', tone: 'accent' });
    expect(menuItem('delete')).toMatchObject({ tone: 'danger', isDanger: true });
    expect(menuItem('plan')).toMatchObject({ href: '/settings/plan-and-billing', tone: 'warning' });
    expect(menuItem('plan').isElsewhere).toBeUndefined();
  });

  it('names the browser and system a candidate is signed in on', () => {
    const windowsChrome =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    const iphoneSafari =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
    const macEdge =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';
    expect(describeDevice(windowsChrome)).toEqual({ browser: 'Chrome', system: 'Windows' });
    expect(describeDevice(iphoneSafari)).toEqual({ browser: 'Safari', system: 'iOS' });
    expect(describeDevice(macEdge)).toEqual({ browser: 'Edge', system: 'macOS' });
    expect(describeDevice('curl/8.0')).toEqual({ browser: 'your browser', system: 'this device' });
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
    expect(clockIn('Europe/London', winter)).toBe('4:45 PM');
    expect(clockIn('Africa/Lagos', winter)).toBe('5:45 PM');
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

  it('checks new passwords against the sign-up rule', () => {
    expect(passwordErrors({ current: '', next: 'short', confirm: 'x' })).toEqual({
      current: 'currentRequired',
      next: 'weak',
      confirm: 'mismatch',
    });
    // Long enough but without a number or a special character.
    expect(passwordErrors({ current: 'old', next: 'longenough', confirm: 'longenough' }).next).toBe(
      'weak',
    );
    expect(
      passwordErrors({ current: 'Same#pass1', next: 'Same#pass1', confirm: 'Same#pass1' }).next,
    ).toBe('reused');
    expect(passwordErrors({ current: 'old', next: 'New#pass22', confirm: 'New#pass22' })).toEqual({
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
    useSettingsStore.getState().update('security', { isTwoStepOn: true });
    useSettingsStore.getState().reset();
    expect(useSettingsStore.getState().security).toEqual(INITIAL_SETTINGS.security);
  });
});
