import { describeActivity } from '../admin/dashboard/activity-descriptions';
import { areaOf, targetOf } from '../admin/audit-logs/audit-log-views';
import { LEGAL_SEED } from './legal-seed';
import { LEGAL_ANNOUNCEMENT, LEGAL_KEYS, LEGAL_RULES } from './legal.constants';
import {
  adminDetail,
  adminSummary,
  bodyBytes,
  etagOf,
  matchesEtag,
  normaliseBody,
  versionView,
  type DocumentRow,
  type VersionRow,
} from './legal-views';

const AT = new Date('2026-12-20T09:00:00.000Z');
const ADA = { firstName: 'Ada', lastName: 'Lovelace' };

const version = (n: number, overrides: Partial<VersionRow> = {}): VersionRow => ({
  version: n,
  title: 'Terms of service',
  body: 'Hello',
  note: null,
  restoredFrom: null,
  usersNotified: false,
  publishedAt: AT,
  publishedBy: null,
  ...overrides,
});

const document = (overrides: Partial<DocumentRow> = {}): DocumentRow => ({
  key: 'terms',
  draftTitle: 'Terms of service',
  draftBody: 'Hello',
  draftRevision: 3,
  draftRestoredFrom: null,
  draftUpdatedAt: AT,
  draftUpdatedBy: ADA,
  versions: [version(2, { publishedBy: ADA })],
  ...overrides,
});

describe('legal document views', () => {
  it('is published when the draft matches the newest version, a draft otherwise', () => {
    expect(adminSummary(document())).toMatchObject({
      status: 'published',
      publishedVersion: 2,
      publishedBy: 'Ada Lovelace',
      draftUpdatedBy: 'Ada Lovelace',
    });
    expect(adminSummary(document({ draftBody: 'Changed' })).status).toBe('draft');
    expect(adminSummary(document({ draftTitle: 'Terms' })).status).toBe('draft');
    expect(adminSummary(document({ versions: [] }))).toMatchObject({
      status: 'draft',
      publishedVersion: null,
      publishedAt: null,
    });
  });

  it('says only Terms and Privacy can tell candidates', () => {
    expect(adminDetail(document()).canNotifyUsers).toBe(true);
    expect(adminDetail(document({ key: 'privacy' })).canNotifyUsers).toBe(true);
    expect(adminDetail(document({ key: 'cookies' })).canNotifyUsers).toBe(false);
    expect(adminDetail(document()).published?.isCurrent).toBe(true);
    expect(adminDetail(document()).maxBodyBytes).toBe(LEGAL_RULES.bodyMaxBytes);
  });

  it('marks the current version in the history', () => {
    expect(versionView(version(2), 2).isCurrent).toBe(true);
    expect(versionView(version(1), 2)).toMatchObject({ isCurrent: false, publishedBy: null });
  });

  it('counts the body in UTF-8 bytes and keeps line endings as \\n', () => {
    expect(bodyBytes('abc')).toBe(3);
    expect(bodyBytes('é')).toBe(2);
    expect(normaliseBody('a\r\nb\rc  \n\n')).toBe('a\nb\nc');
  });

  it('matches weak and strong ETags, lists and *', () => {
    const tag = etagOf(['document', 'terms', '2']);
    expect(tag).toMatch(/^W\/"[\w-]{22}"$/);
    expect(etagOf(['document', 'terms', '3'])).not.toBe(tag);
    expect(matchesEtag(tag, tag)).toBe(true);
    expect(matchesEtag(tag.replace('W/', ''), tag)).toBe(true);
    expect(matchesEtag(`"other", ${tag}`, tag)).toBe(true);
    expect(matchesEtag('*', tag)).toBe(true);
    expect(matchesEtag('"other"', tag)).toBe(false);
    expect(matchesEtag(undefined, tag)).toBe(false);
  });
});

describe('legal starting texts', () => {
  it('has every document, within the limits and without long dashes', () => {
    for (const key of LEGAL_KEYS) {
      const seed = LEGAL_SEED[key];
      expect(seed.title.length).toBeLessThanOrEqual(LEGAL_RULES.titleMax);
      expect(bodyBytes(seed.body)).toBeLessThanOrEqual(LEGAL_RULES.bodyMaxBytes);
      expect(`${seed.title}${seed.body}`).not.toMatch(/[—–]/);
    }
    expect(LEGAL_SEED.privacy.body).toContain('## The short version');
  });

  it('keeps the announcements within the announcement limits', () => {
    for (const words of Object.values(LEGAL_ANNOUNCEMENT)) {
      expect(words.title.length).toBeLessThanOrEqual(50);
      expect(words.body.length).toBeLessThanOrEqual(120);
    }
  });
});

describe('legal events in the audit log and dashboard', () => {
  it('describes drafts, publishes and restores', () => {
    const meta = { documentKey: 'terms', title: 'Terms of service', version: 3 };
    expect(describeActivity('admin.legal.draft_saved', meta, null)).toBe(
      'Edited the draft of the Terms of service',
    );
    expect(describeActivity('admin.legal.published', meta, null)).toBe(
      'Published the Terms of service (version 3)',
    );
    expect(describeActivity('admin.legal.restored', meta, null)).toBe(
      'Restored version 3 of the Terms of service into the draft',
    );
    expect(describeActivity('admin.legal.published', {}, null)).toBe('Published a legal document');
    expect(describeActivity('admin.legal.code_sent', meta, null)).toBeNull();
  });

  it('puts them under Legal documents, pointing at the document', () => {
    expect(areaOf('admin.legal.published').key).toBe('legal');
    expect(
      targetOf('admin.legal.published', { documentKey: 'privacy', title: 'Privacy policy' }),
    ).toEqual({
      type: 'legal_document',
      id: 'privacy',
      label: 'Privacy policy',
      href: '/legal/privacy',
    });
  });
});
