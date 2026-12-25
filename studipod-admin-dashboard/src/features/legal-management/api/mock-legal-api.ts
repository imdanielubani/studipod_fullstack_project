import { ApiError } from '@/services/http/api-error';

import {
  LEGAL_ERROR_CODES as CODES,
  LEGAL_KEYS,
  LEGAL_LIMITS,
  type LegalApi,
  type LegalChallenge,
  type LegalDetail,
  type LegalKey,
  type LegalVersionDetail,
  type PublishInput,
} from './contract';

/** Any other code is refused, as the API would. */
export const MOCK_LEGAL_CODE = '123456';

const LATENCY_MS = 300;
const ADMIN_NAME = 'Amara Obi';
const MAX_BODY_BYTES = 100 * 1024;
const NOTIFIABLE: readonly LegalKey[] = ['terms', 'privacy'];
const STARTED_AT = '2026-11-01T09:00:00.000Z';
const MINUTE_MS = 60_000;

const TITLES: Record<LegalKey, string> = {
  terms: 'Terms of service',
  privacy: 'Privacy policy',
  cookies: 'Cookie policy',
  community: 'Community guidelines',
  'acceptable-use': 'Acceptable use policy',
};

const holding = (name: string) =>
  `StudiPod’s legal adviser is finalising the ${name}. The full document will appear here once it’s final.\n\nQuestions? Email [privacy@studipod.com](mailto:privacy@studipod.com).`;

type MockVersion = Omit<LegalVersionDetail, 'isCurrent'>;
type MockDocument = {
  key: LegalKey;
  draft: LegalDetail['draft'];
  draftUpdatedAt: string;
  draftUpdatedBy: string | null;
  versions: MockVersion[];
};

function fail(status: number, code: string, message: string, meta: object = {}): never {
  throw new ApiError({ status, code, message, requestId: 'mock_req', meta: { ...meta } });
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const bytes = (text: string) => new TextEncoder().encode(text).length;

/**
 * Development-only legal documents API (NEXT_PUBLIC_AUTH_MOCK=true). Data lives in memory
 * for the page load and follows the backend's rules: draft revisions, the size limit,
 * emailed codes ({@link MOCK_LEGAL_CODE}) and immutable versions.
 */
export function createMockLegalApi({ latencyMs = LATENCY_MS } = {}): LegalApi {
  const documents = new Map<LegalKey, MockDocument>(
    LEGAL_KEYS.map((key) => {
      const body = holding(TITLES[key]);
      return [
        key,
        {
          key,
          draft: { title: TITLES[key], body, revision: 1, restoredFrom: null },
          draftUpdatedAt: STARTED_AT,
          draftUpdatedBy: null,
          versions: [
            {
              version: 1,
              title: TITLES[key],
              body,
              note: null,
              restoredFrom: null,
              usersNotified: false,
              publishedAt: STARTED_AT,
              publishedBy: null,
            },
          ],
        },
      ];
    }),
  );
  const challenges = new Map<string, { key: LegalKey; input: PublishInput }>();
  let challengeCount = 0;

  const find = (key: string): MockDocument => {
    const found = documents.get(key as LegalKey);
    if (!found) fail(404, CODES.notFound, 'That legal document does not exist.');
    return found;
  };
  const latest = (document: MockDocument) => document.versions.at(-1) ?? null;
  const checkRevision = (document: MockDocument, revision: number) => {
    if (revision !== document.draft.revision) {
      fail(409, CODES.draftChanged, 'Someone else changed this draft.', {
        revision: document.draft.revision,
      });
    }
  };
  const hasChanges = (document: MockDocument) => {
    const current = latest(document);
    return (
      !current || current.title !== document.draft.title || current.body !== document.draft.body
    );
  };

  const detail = (document: MockDocument): LegalDetail => {
    const current = latest(document);
    return {
      key: document.key,
      title: document.draft.title,
      status: hasChanges(document) ? 'draft' : 'published',
      publishedVersion: current?.version ?? null,
      publishedAt: current?.publishedAt ?? null,
      publishedBy: current?.publishedBy ?? null,
      draftUpdatedAt: document.draftUpdatedAt,
      draftUpdatedBy: document.draftUpdatedBy,
      draft: { ...document.draft },
      published: current ? { ...current, isCurrent: true } : null,
      canNotifyUsers: NOTIFIABLE.includes(document.key),
      maxBodyBytes: MAX_BODY_BYTES,
    };
  };

  const challenge = (): LegalChallenge => {
    const now = Date.now();
    return {
      challengeId: `mock_legal_${(challengeCount += 1)}`,
      maskedEmail: 'am***@studipod.com',
      codeExpiresAt: new Date(now + 10 * MINUTE_MS).toISOString(),
      resendAvailableAt: new Date(now + MINUTE_MS).toISOString(),
    };
  };

  const later = async <T>(run: () => T): Promise<T> => {
    await wait(latencyMs);
    return run();
  };

  return {
    list: () =>
      later(() =>
        LEGAL_KEYS.map((key) => {
          const {
            draft: _draft,
            published: _published,
            canNotifyUsers: _n,
            maxBodyBytes: _m,
            ...row
          } = detail(find(key));
          return row;
        }),
      ),
    get: (key) => later(() => detail(find(key))),
    saveDraft: (key, input) =>
      later(() => {
        const document = find(key);
        checkRevision(document, input.revision);
        const body = input.body.replace(/\r\n?/g, '\n').trimEnd();
        if (bytes(body) > MAX_BODY_BYTES) {
          fail(413, CODES.tooLarge, 'The text is too long.', {
            bytes: bytes(body),
            maxBytes: MAX_BODY_BYTES,
          });
        }
        document.draft = {
          title: input.title.trim(),
          body,
          revision: document.draft.revision + 1,
          restoredFrom: document.draft.restoredFrom,
        };
        document.draftUpdatedAt = new Date().toISOString();
        document.draftUpdatedBy = ADMIN_NAME;
        return detail(document);
      }),
    startPublish: (key, input) =>
      later(() => {
        const document = find(key);
        checkRevision(document, input.revision);
        if (!hasChanges(document)) fail(409, CODES.nothingToPublish, 'Nothing has changed.');
        if (input.notifyUsers && !NOTIFIABLE.includes(document.key)) {
          fail(400, CODES.cannotNotify, 'Only the Terms and Privacy policy can tell users.');
        }
        const next = challenge();
        challenges.set(next.challengeId, { key: document.key, input });
        return next;
      }),
    confirmPublish: (challengeId, code) =>
      later(() => {
        const pending = challenges.get(challengeId);
        if (!pending) fail(410, 'CHALLENGE_EXPIRED', 'This confirmation has expired.');
        if (code !== MOCK_LEGAL_CODE) {
          fail(400, 'CODE_INCORRECT', 'That code is incorrect.', { attemptsRemaining: 4 });
        }
        challenges.delete(challengeId);
        const document = find(pending.key);
        checkRevision(document, pending.input.revision);
        const version = (latest(document)?.version ?? 0) + 1;
        document.versions.push({
          version,
          title: document.draft.title,
          body: document.draft.body,
          note: pending.input.note?.trim() || null,
          restoredFrom: document.draft.restoredFrom,
          usersNotified: pending.input.notifyUsers === true,
          publishedAt: new Date().toISOString(),
          publishedBy: ADMIN_NAME,
        });
        document.draft = { ...document.draft, restoredFrom: null };
        return detail(document);
      }),
    resendCode: (challengeId) =>
      later(() => {
        const pending = challenges.get(challengeId);
        if (!pending) fail(410, 'CHALLENGE_EXPIRED', 'This confirmation has expired.');
        return { ...challenge(), challengeId };
      }),
    versions: (key, page) =>
      later(() => {
        const document = find(key);
        const current = latest(document)?.version ?? null;
        const newestFirst = [...document.versions].reverse();
        const start = (page - 1) * LEGAL_LIMITS.pageSize;
        return {
          items: newestFirst
            .slice(start, start + LEGAL_LIMITS.pageSize)
            .map(({ body: _body, ...row }) => ({ ...row, isCurrent: row.version === current })),
          total: newestFirst.length,
          page,
          pageSize: LEGAL_LIMITS.pageSize,
        };
      }),
    version: (key, version) =>
      later(() => {
        const document = find(key);
        const found = document.versions.find((item) => item.version === version);
        if (!found) fail(404, CODES.notFound, 'That version does not exist.');
        return { ...found, isCurrent: found.version === latest(document)?.version };
      }),
    restore: (key, version, revision) =>
      later(() => {
        const document = find(key);
        checkRevision(document, revision);
        const found = document.versions.find((item) => item.version === version);
        if (!found) fail(404, CODES.notFound, 'That version does not exist.');
        document.draft = {
          title: found.title,
          body: found.body,
          revision: document.draft.revision + 1,
          restoredFrom: found.version,
        };
        document.draftUpdatedAt = new Date().toISOString();
        document.draftUpdatedBy = ADMIN_NAME;
        return detail(document);
      }),
  };
}
