import { addDays, addMinutes, addSeconds, subDays, subHours } from 'date-fns';

import { MANY_EXAMS } from '@/features/matching-management/api/mock-matching-exams';
import { ApiError } from '@/services/http/api-error';

import {
  USERS_ERROR_CODES as CODES,
  type ActionChallenge,
  type DeactivationRequest,
  type StartActionInput,
  type UserAction,
  type UserFilterOptions,
  type UserProfile,
  type UserRow,
  type UserStatus,
  type UsersApi,
} from './contract';
import { samplePhoto } from './mock-photos';

/**
 * Development-only users API (NEXT_PUBLIC_AUTH_MOCK=true). Data lives in memory
 * for the page load and follows the backend's rules: which actions each status
 * allows, the emailed code (always 123456 here), tries and resend waits.
 */
export const MOCK_ACTION_CODE = '123456';
const LATENCY_MS = 400;
const PAGE_SIZE = 8;
const MAX_TRIES = 5;
const CODE_MINUTES = 10;
const RESEND_SECONDS = 45;
const REVEAL_MINUTES = 10;
const ADMIN_MASKED_EMAIL = 'd••••@studipod.com';
const ADMIN_NAME = 'Daniel Ubani';
const REASON_MAX = 1000;
/** Granted Plus by an administrator: they own the sample study groups. */
const PLUS_EMAILS: ReadonlySet<string> = new Set([
  'chiamaka.eze@gmail.com',
  'rahul.menon@outlook.com',
  'sofia.alvarez@gmail.com',
  'aisha.khan@yahoo.com',
  'tunde.bakare@gmail.com',
  'grace.wanjiru@gmail.com',
  'yuki.kato@gmail.com',
  'kwame.asante@gmail.com',
]);

const iso = (date: Date) => date.toISOString();
const wait = () => new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
function fail(status: number, code: string, message: string, meta: object = {}): never {
  throw new ApiError({ status, code, message, requestId: 'mock_req', meta: { ...meta } });
}

const BLOCK_REASONS = [
  ['scam-or-fraud', 'Scam or fraud'],
  ['harassment', 'Harassment or bullying'],
  ['hate-or-abuse', 'Hate or abuse'],
  ['sexual-content', 'Sexual content'],
  ['spam', 'Spam'],
  ['fake-account', 'Fake account or impersonation'],
  ['other', 'Something else'],
] as const;

const ALLOWED_FROM: Record<UserAction, ReadonlyArray<UserStatus>> = {
  reactivate: ['suspended'],
  block: ['active', 'suspended'],
  unblock: ['blocked'],
  'show-contact': ['active', 'pending', 'suspended', 'blocked', 'deactivation-requested'],
  'approve-deactivation': ['deactivation-requested'],
  'sign-out-everywhere': ['active', 'pending', 'suspended', 'deactivation-requested'],
  'reset-two-step': ['active', 'suspended', 'blocked'],
};

type MockUser = UserRow & {
  firstName: string;
  email: string;
  examId: string;
  professionId: string;
  levelId: string;
  joinedAt: string;
  restriction: UserProfile['restriction'];
  request: { reason: string; details: string | null; requestedAt: string } | null;
  openTickets: string[];
};

const PEOPLE: Array<
  [string, string, string, string, string, string, UserStatus, number | null, string]
> = [
  // first, last, email, country, profession id, level id, status, hours since active, exam
  ['Chiamaka', 'Eze', 'chiamaka.eze@gmail.com', 'NG', 'nurse', 'bachelors', 'active', 0, 'nmc-cbt'],
  ['Rahul', 'Menon', 'rahul.menon@outlook.com', 'IN', 'doctor', 'bachelors', 'active', 3, 'plab-1'],
  [
    'Sofia',
    'Alvarez',
    'sofia.alvarez@gmail.com',
    'MX',
    'doctor',
    'masters',
    'active',
    26,
    'usmle-1',
  ],
  [
    'Aisha',
    'Khan',
    'aisha.khan@yahoo.com',
    'PK',
    'pharmacist',
    'bachelors',
    'active',
    72,
    'plab-1',
  ],
  [
    'Tunde',
    'Bakare',
    'tunde.bakare@gmail.com',
    'NG',
    'engineer',
    'bachelors',
    'active',
    170,
    'aws-saa',
  ],
  [
    'Fatima',
    'Bello',
    'fatima.bello@yahoo.com',
    'NG',
    'pharmacist',
    'bachelors',
    'pending',
    3,
    'plab-1',
  ],
  [
    'Daniel',
    'Mensah',
    'daniel.mensah@gmail.com',
    'GH',
    'accountant',
    'professional',
    'suspended',
    5,
    'acca-sbl',
  ],
  [
    'Bilal',
    'Ahmed',
    'bilal.ahmed@gmail.com',
    'PK',
    'doctor',
    'bachelors',
    'deactivation-requested',
    170,
    'plab-1',
  ],
  [
    'Grace',
    'Wanjiru',
    'grace.wanjiru@gmail.com',
    'KE',
    'nurse',
    'bachelors',
    'active',
    24,
    'nmc-cbt',
  ],
  ['Yuki', 'Kato', 'yuki.kato@gmail.com', 'JP', 'engineer', 'masters', 'active', 50, 'aws-saa'],
  [
    'Viktor',
    'Sand',
    'viktor.sand@proton.me',
    'SE',
    'engineer',
    'bachelors',
    'blocked',
    400,
    'aws-saa',
  ],
  ['Lena', 'Petrov', 'lena.petrov@gmail.com', 'BG', 'doctor', 'masters', 'active', 2, 'usmle-1'],
  [
    'Sofia',
    'Rossi',
    'sofia.rossi@gmail.com',
    'IT',
    'nurse',
    'bachelors',
    'deactivation-requested',
    200,
    'nmc-cbt',
  ],
  [
    'Kwame',
    'Asante',
    'kwame.asante@gmail.com',
    'GH',
    'accountant',
    'professional',
    'active',
    9,
    'acca-sbl',
  ],
];

const COUNTRY_NAMES: Record<string, string> = {
  NG: 'Nigeria',
  IN: 'India',
  MX: 'Mexico',
  PK: 'Pakistan',
  GH: 'Ghana',
  KE: 'Kenya',
  JP: 'Japan',
  SE: 'Sweden',
  BG: 'Bulgaria',
  IT: 'Italy',
};
const PROFESSIONS: Record<string, string> = {
  nurse: 'Nurse or midwife',
  doctor: 'Medical doctor',
  pharmacist: 'Pharmacist',
  engineer: 'Software engineer',
  accountant: 'Accountant',
};
const LEVELS: Record<string, string> = {
  bachelors: 'Bachelor’s degree',
  masters: 'Master’s degree',
  professional: 'Professional qualification',
};
const EXAMS: Record<string, [string, string]> = {
  'nmc-cbt': ['NMC CBT', 'Nursing and Midwifery Council'],
  'plab-1': ['PLAB 1', 'General Medical Council'],
  'usmle-1': ['USMLE Step 1', 'NBME'],
  'aws-saa': ['AWS Solutions Architect', 'Amazon Web Services'],
  'acca-sbl': ['ACCA Strategic Business Leader', 'ACCA'],
};

/** Candidates can prepare for up to 1,000 exams; this one has a long list. */
const MANY_EXAMS_EMAIL = 'rahul.menon@outlook.com';

function extraExams(u: { email: string; examId: string }): UserProfile['exams'] {
  if (u.email !== MANY_EXAMS_EMAIL) return [];
  return MANY_EXAMS.filter((exam) => exam.id !== u.examId).map((exam, index) => ({
    examId: exam.id,
    name: exam.name,
    organisation: null,
    month: `2027-${String((index % 12) + 1).padStart(2, '0')}`,
    subjects: [],
    days: [],
    isCurrent: true,
  }));
}

function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  const dot = domain.lastIndexOf('.');
  return `${local[0]}•••@${domain[0]}•••${domain.slice(dot)}`;
}

function seed(now: Date): MockUser[] {
  return PEOPLE.map(
    ([first, last, email, country, profession, level, status, hours, exam], index) => {
      const id = `0193a1b2-c3d4-7e5f-8a9b-${(0x2f81c0aa + index * 0x1111).toString(16).padStart(12, '0')}`;
      const isRestricted = status === 'suspended' || status === 'blocked';
      return {
        id,
        reference: `usr_${id.slice(-8)}`,
        name: `${first} ${last}`,
        firstName: first,
        initials: `${first[0]}${last[0]}`,
        photoUrl: samplePhoto(index),
        email,
        maskedEmail: maskEmail(email),
        profession: PROFESSIONS[profession] ?? null,
        professionId: profession,
        educationLevel: LEVELS[level] ?? null,
        levelId: level,
        country: { code: country, name: COUNTRY_NAMES[country] ?? country },
        plan: PLUS_EMAILS.has(email) ? 'plus' : 'free',
        status,
        examId: exam,
        lastActiveAt: hours === null ? null : iso(subHours(now, hours)),
        isOnline: hours === 0,
        joinedAt: iso(subDays(now, 40 + index * 9)),
        restriction: isRestricted
          ? {
              kind: status === 'blocked' ? 'blocked' : 'suspended',
              at: iso(subDays(now, 3)),
              reason: status === 'blocked' ? 'Scam or fraud' : 'Reported by 3 candidates',
              details: status === 'blocked' ? 'Asked other candidates for money (RPT-2057).' : null,
              by: status === 'blocked' ? ADMIN_NAME : null,
            }
          : null,
        request:
          status === 'deactivation-requested'
            ? {
                reason: index % 2 ? 'I passed my exam' : 'I don’t use StudiPod any more',
                details: index % 2 ? null : 'Thanks for everything.',
                requestedAt: iso(subDays(now, index % 2 ? 19 : 4)),
              }
            : null,
        openTickets: first === 'Bilal' ? ['TCK-8851'] : [],
      } satisfies MockUser;
    },
  );
}

type Challenge = {
  id: string;
  userId: string;
  action: UserAction;
  input: StartActionInput;
  codeExpiresAt: Date;
  resendAvailableAt: Date;
  triesLeft: number;
};

const ANSWER_DAYS = 30;
const URGENT_DAYS = 14;

/** Mock UsersApi: everything in memory, the code is always 123456. */
export function createMockUsersApi(): UsersApi {
  const now = () => new Date();
  let users = seed(now());
  let challenge: Challenge | null = null;
  const reveals = new Map<string, Date>();
  /** People signed out of every device in this visit. */
  const signedOut = new Set<string>();
  /** Two-step turned off by an administrator (the sample has it on for every third user). */
  const twoStepReset = new Set<string>();
  const twoStepOf = (u: MockUser, index: number) =>
    index % 3 === 0 && !twoStepReset.has(u.id)
      ? { enabled: true, enabledAt: u.joinedAt, recoveryCodesLeft: index === 0 ? 2 : 10 }
      : { enabled: false, enabledAt: null, recoveryCodesLeft: 0 };
  const planChangedAt = new Map<string, string>();

  const find = (id: string) => {
    const user = users.find((u) => u.id === id);
    if (!user) fail(404, CODES.notFound, 'That user doesn’t exist.');
    return user;
  };
  const update = (id: string, change: Partial<MockUser>) => {
    users = users.map((u) => (u.id === id ? { ...u, ...change } : u));
  };
  const visible = () => users.filter((u) => u.status !== 'deactivated');

  const requestOf = (u: MockUser): DeactivationRequest | null => {
    if (!u.request) return null;
    const answerBy = addDays(new Date(u.request.requestedAt), ANSWER_DAYS);
    const daysLeft = Math.max(0, Math.ceil((answerBy.getTime() - Date.now()) / 86_400_000));
    return {
      userId: u.id,
      reference: u.reference,
      name: u.name,
      firstName: u.firstName,
      initials: u.initials,
      photoUrl: u.photoUrl,
      maskedEmail: u.maskedEmail,
      reason: u.request.reason,
      details: u.request.details,
      plan: u.plan,
      requestedAt: u.request.requestedAt,
      answerBy: iso(answerBy),
      daysLeft,
      isUrgent: daysLeft <= URGENT_DAYS,
      openTickets: u.openTickets,
    };
  };

  const row = (u: MockUser): UserRow => ({
    id: u.id,
    reference: u.reference,
    name: u.name,
    initials: u.initials,
    photoUrl: u.photoUrl,
    maskedEmail: u.maskedEmail,
    profession: u.profession,
    educationLevel: u.educationLevel,
    country: u.country,
    plan: u.plan,
    status: u.status,
    lastActiveAt: u.lastActiveAt,
    isOnline: u.isOnline,
  });

  /** A believable mobile number for some people (the rest haven't added one). */
  const mobileOf = (u: MockUser) =>
    u.country?.code === 'NG' && u.status !== 'pending' ? '+2348031234214' : null;

  const shownContact = (u: MockUser) => {
    const until = reveals.get(u.id);
    return until && until > now()
      ? { email: u.email, phone: mobileOf(u), until: iso(until) }
      : null;
  };

  /** Settings › account details: Google for some, a waiting email change, data requests. */
  const accountExtras = (u: MockUser) => {
    const index = users.findIndex((entry) => entry.id === u.id);
    const hasGoogle = index % 3 === 1;
    return {
      signIn: hasGoogle ? ['password' as const, 'google' as const] : ['password' as const],
      openSessions: u.status === 'blocked' || signedOut.has(u.id) ? 0 : index === 0 ? 3 : 1,
      twoStep: twoStepOf(u, index),
      pendingEmailChange:
        index === 0
          ? {
              maskedEmail: 'c•••@y•••.com',
              requestedAt: iso(subDays(now(), 0)),
              expiresAt: iso(addDays(now(), 1)),
            }
          : null,
      linkedAccounts: hasGoogle
        ? [
            {
              provider: 'google' as const,
              maskedEmail: u.maskedEmail,
              linkedAt: u.joinedAt,
              lastUsedAt: iso(subDays(now(), 1)),
            },
          ]
        : [],
      dataExports:
        index === 0
          ? [
              {
                id: `${u.id}-export-2`,
                status: 'ready' as const,
                requestedAt: iso(subDays(now(), 2)),
                readyAt: iso(subDays(now(), 2)),
                expiresAt: iso(addDays(now(), 5)),
              },
              {
                id: `${u.id}-export-1`,
                status: 'expired' as const,
                requestedAt: iso(subDays(now(), 40)),
                readyAt: iso(subDays(now(), 40)),
                expiresAt: iso(subDays(now(), 33)),
              },
            ]
          : [],
    };
  };

  const profile = (u: MockUser): UserProfile => {
    const [examName, organisation] = EXAMS[u.examId] ?? [u.examId, null];
    return {
      id: u.id,
      reference: u.reference,
      firstName: u.firstName,
      name: u.name,
      initials: u.initials,
      photoUrl: u.photoUrl,
      status: u.status,
      joinedAt: u.joinedAt,
      lastActiveAt: u.lastActiveAt,
      isOnline: u.isOnline,
      plan: u.plan,
      about: {
        country: u.country,
        timezone: 'Africa/Lagos',
        languages: ['English'],
        profession: u.profession,
        educationLevel: u.educationLevel,
        studyTimes: ['morning', 'evening'],
        ...(u.status === 'pending'
          ? { region: null, aboutYou: null, sessionMinutes: null, partnerLevel: null }
          : {
              region: 'Lagos',
              aboutYou: `${u.firstName} here. Happy to run mock questions and take turns as the examiner.`,
              sessionMinutes: 60,
              partnerLevel: 'similar' as const,
            }),
      },
      contact: {
        maskedEmail: u.maskedEmail,
        maskedPhone: mobileOf(u) ? '+234 ••• 4214' : null,
        shown: shownContact(u),
      },
      account: {
        emailConfirmedAt: u.status === 'pending' ? null : u.joinedAt,
        ...accountExtras(u),
      },
      restriction: u.restriction,
      exams: [
        {
          examId: u.examId,
          name: examName,
          organisation,
          month: '2027-03',
          subjects: ['Paper 1', 'Paper 2'],
          days: ['2027-03-12'],
          isCurrent: true,
        },
        ...extraExams(u),
      ],
      activity: [
        ...(u.lastActiveAt
          ? [
              {
                id: `${u.id}-signin`,
                kind: 'signed-in' as const,
                at: u.lastActiveAt,
                title: 'Signed in',
                detail: `Chrome on Windows · ${u.country?.name ?? 'Unknown'}`,
              },
            ]
          : []),
        {
          id: `${u.id}-made`,
          kind: 'account-made' as const,
          at: u.joinedAt,
          title: 'Made an account',
          detail: 'With email and password',
        },
      ],
      support: u.openTickets.map((reference, index) => ({
        id: `${u.id}-ticket-${index}`,
        reference,
        subject: 'Video won’t load in my session',
        topic: 'video',
        status: 'open',
        createdAt: iso(subDays(now(), 2)),
      })),
    };
  };

  const challengeView = (c: Challenge): ActionChallenge => ({
    challengeId: c.id,
    maskedEmail: ADMIN_MASKED_EMAIL,
    codeExpiresAt: iso(c.codeExpiresAt),
    resendAvailableAt: iso(c.resendAvailableAt),
  });

  const apply = (c: Challenge) => {
    const at = iso(now());
    switch (c.action) {
      case 'reactivate':
      case 'unblock':
        update(c.userId, { status: 'active', restriction: null });
        return {};
      case 'block': {
        const label = BLOCK_REASONS.find(([value]) => value === c.input.category)?.[1] ?? null;
        update(c.userId, {
          status: 'blocked',
          isOnline: false,
          request: null,
          restriction: {
            kind: 'blocked',
            at,
            reason: label,
            details: c.input.reason,
            by: ADMIN_NAME,
          },
        });
        return {};
      }
      case 'show-contact': {
        const until = addMinutes(now(), REVEAL_MINUTES);
        reveals.set(c.userId, until);
        const user = find(c.userId);
        return { contact: { email: user.email, phone: null, until: iso(until) } };
      }
      case 'approve-deactivation':
        update(c.userId, { status: 'deactivated', request: null, isOnline: false });
        return { eraseAt: iso(addDays(now(), ANSWER_DAYS)) };
      case 'sign-out-everywhere': {
        const sessionsEnded = accountExtras(find(c.userId)).openSessions;
        signedOut.add(c.userId);
        update(c.userId, { isOnline: false });
        return { sessionsEnded };
      }
      case 'reset-two-step':
        twoStepReset.add(c.userId);
        return {};
    }
  };

  return {
    async listUsers({ tab, search, filters, page }) {
      await wait();
      const term = search.trim().toLowerCase();
      const all = visible();
      const inTab = all.filter((u) => tab === 'all' || u.status === tab);
      const matches = inTab.filter((u) => {
        if (term.startsWith('usr_')) {
          if (!u.reference.endsWith(term.slice(4))) return false;
        } else if (term.includes('@')) {
          if (u.email.toLowerCase() !== term) return false;
        } else if (term && !u.name.toLowerCase().includes(term)) return false;
        if (filters.country && u.country?.code !== filters.country) return false;
        if (filters.exam && u.examId !== filters.exam) return false;
        if (filters.plan && u.plan !== filters.plan) return false;
        if (filters.status && u.status !== filters.status) return false;
        if (filters.profession && u.professionId !== filters.profession) return false;
        if (filters.educationLevel && u.levelId !== filters.educationLevel) return false;
        return true;
      });
      const start = (page - 1) * PAGE_SIZE;
      const count = (status: UserStatus) => all.filter((u) => u.status === status).length;
      return {
        items: matches.slice(start, start + PAGE_SIZE).map(row),
        total: matches.length,
        page,
        pageSize: PAGE_SIZE,
        counts: {
          all: all.length,
          suspended: count('suspended'),
          blocked: count('blocked'),
          deactivation: count('deactivation-requested'),
        },
        stats: {
          activeThisMonth: all.filter(
            (u) => u.lastActiveAt && new Date(u.lastActiveAt) > subDays(now(), 30),
          ).length,
          pendingVerification: count('pending'),
          suspended: count('suspended'),
        },
      };
    },

    async filterOptions(): Promise<UserFilterOptions> {
      await wait();
      const options = (record: Record<string, string>) =>
        Object.entries(record)
          .map(([value, label]) => ({ value, label }))
          .sort((a, b) => a.label.localeCompare(b.label));
      return {
        countries: options(COUNTRY_NAMES),
        exams: options(Object.fromEntries(Object.entries(EXAMS).map(([id, [name]]) => [id, name]))),
        professions: options(PROFESSIONS),
        educationLevels: options(LEVELS),
        blockReasons: BLOCK_REASONS.map(([value, label]) => ({ value, label })),
      };
    },

    async deactivationRequests() {
      await wait();
      return users
        .flatMap((u) => requestOf(u) ?? [])
        .sort((a, b) => a.answerBy.localeCompare(b.answerBy));
    },

    async getUser(id) {
      await wait();
      return profile(find(id));
    },

    async startAction(userId, input) {
      await wait();
      const user = find(userId);
      if (!ALLOWED_FROM[input.action].includes(user.status)) {
        fail(409, CODES.actionNotAllowed, 'That can’t be done to this account right now.');
      }
      if (input.action === 'reset-two-step' && !accountExtras(user).twoStep.enabled) {
        fail(409, CODES.twoStepNotOn, 'Two-step verification is already off.');
      }
      if (input.action === 'approve-deactivation' && user.openTickets.length > 0) {
        fail(409, CODES.deactivationBlocked, 'A support ticket is still open.', {
          openTickets: user.openTickets,
        });
      }
      challenge = {
        id: `chl_${Date.now()}`,
        userId,
        action: input.action,
        input,
        codeExpiresAt: addMinutes(now(), CODE_MINUTES),
        resendAvailableAt: addSeconds(now(), RESEND_SECONDS),
        triesLeft: MAX_TRIES,
      };
      return challengeView(challenge);
    },

    async resendCode(challengeId) {
      await wait();
      if (!challenge || challenge.id !== challengeId) {
        fail(410, CODES.challengeExpired, 'This confirmation has expired. Start again.');
      }
      if (challenge.resendAvailableAt > now()) {
        fail(429, CODES.resendTooSoon, 'Wait a moment before asking for another code.', {
          resendAvailableAt: iso(challenge.resendAvailableAt),
        });
      }
      challenge = {
        ...challenge,
        codeExpiresAt: addMinutes(now(), CODE_MINUTES),
        resendAvailableAt: addSeconds(now(), RESEND_SECONDS),
      };
      return {
        codeExpiresAt: iso(challenge.codeExpiresAt),
        resendAvailableAt: iso(challenge.resendAvailableAt),
      };
    },

    async confirmAction(challengeId, code) {
      await wait();
      if (!challenge || challenge.id !== challengeId) {
        fail(410, CODES.challengeExpired, 'This confirmation has expired. Start again.');
      }
      if (challenge.codeExpiresAt <= now()) {
        fail(400, CODES.codeExpired, 'That code has expired. Send a new one.');
      }
      if (code !== MOCK_ACTION_CODE) {
        const triesLeft = challenge.triesLeft - 1;
        if (triesLeft <= 0) {
          challenge = null;
          fail(423, CODES.accountLocked, 'Too many wrong codes. Try again in 15 minutes.', {
            lockedUntil: iso(addMinutes(now(), 15)),
          });
        }
        challenge = { ...challenge, triesLeft };
        fail(400, CODES.codeIncorrect, 'That code is incorrect.', { attemptsRemaining: triesLeft });
      }
      const done = challenge;
      challenge = null;
      return { action: done.action, userId: done.userId, ...apply(done) };
    },

    async hideContact(userId) {
      await wait();
      find(userId);
      reveals.delete(userId);
    },

    async changePlan(userId, { plan, reason }) {
      await wait();
      const trimmed = reason.trim();
      if (!trimmed || trimmed.length > REASON_MAX) {
        throw new ApiError({
          status: 400,
          code: CODES.validation,
          message: 'Some fields are missing or invalid.',
          requestId: 'mock_req',
          fieldErrors: [{ field: 'reason', issue: trimmed ? 'tooLong' : 'required' }],
        });
      }
      const user = find(userId);
      // The same plan again changes nothing (and isn't audited).
      if (user.plan === plan) {
        return { userId, plan, planUpdatedAt: planChangedAt.get(userId) ?? null };
      }
      const at = iso(now());
      planChangedAt.set(userId, at);
      update(userId, { plan });
      return { userId, plan, planUpdatedAt: at };
    },

    async declineDeactivation(userId) {
      await wait();
      const user = find(userId);
      if (!user.request) {
        fail(409, CODES.noDeactivationRequest, 'There’s no request waiting for an answer.');
      }
      update(userId, { status: 'active', request: null });
    },
  };
}
