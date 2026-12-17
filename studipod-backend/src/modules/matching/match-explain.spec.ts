import { parseEmails } from '../../cli/matching-explain.input';
import {
  explainDirection,
  formatExplanation,
  type ExplainInput,
  type ExplainPerson,
  type PairFacts,
} from './match-explain';
import { DEFAULT_MATCHING_SETTINGS } from './matching.constants';
import type { ScoreContext } from './match-score';

const NOW = new Date('2026-12-14T12:00:00Z');
const EXAMS: Record<string, string> = {
  'gb-final-frca': 'Final FRCA',
  'gb-plab-1': 'PLAB 1',
  'ng-plab-1': 'PLAB 1',
  'gb-primary-frca': 'Primary FRCA',
};
const ANAESTHETICS = { id: 'anaesthetics', name: 'Anaesthetics' };
const scoring: ScoreContext = {
  now: NOW,
  examName: (id) => EXAMS[id] ?? id,
  examCategory: (id) => (id.endsWith('frca') ? ANAESTHETICS : null),
};
const settings = DEFAULT_MATCHING_SETTINGS;

function person(overrides: Partial<ExplainPerson> = {}): ExplainPerson {
  return {
    id: '0193a0b4-0000-7000-8000-00000000000a',
    name: 'Amara Okafor',
    email: 'amara.okafor@example.com',
    status: 'ACTIVE',
    emailVerified: true,
    onboardingFinished: true,
    answers: {
      location: { homeCountry: 'GB', regionId: 'all', timezone: 'Europe/London' },
      exam: { exams: [{ examId: 'gb-final-frca', month: null }] },
    },
    requestedExams: [],
    ...overrides,
  };
}

const kwame = (overrides: Partial<ExplainPerson> = {}) =>
  person({
    id: '0193a0b4-0000-7000-8000-00000000000b',
    name: 'Kwame Mensah',
    email: 'kwame.mensah@example.com',
    answers: {
      location: { homeCountry: 'AU', regionId: 'all', timezone: 'Australia/Sydney' },
      exam: { exams: [{ examId: 'gb-final-frca', month: null }] },
    },
    ...overrides,
  });

const NO_TIES: PairFacts = {
  viewerBlockedOther: false,
  otherBlockedViewer: false,
  partnersSince: null,
  latestRequest: null,
  inPool: true,
};

function input(overrides: Partial<ExplainInput> = {}): ExplainInput {
  return {
    viewerEmail: 'amara.okafor@example.com',
    otherEmail: 'kwame.mensah@example.com',
    viewer: person(),
    other: kwame(),
    facts: NO_TIES,
    settings,
    scoring,
    ...overrides,
  };
}

describe('explainDirection', () => {
  it('prints every check, the score and "visible" for two people on the same exam', () => {
    const explanation = explainDirection(input());

    expect(explanation.answer).toBe('visible');
    expect(formatExplanation(explanation, settings.weights)).toEqual([
      'Does Amara Okafor see Kwame Mensah?',
      '  [ok  ] Viewer exists: Amara Okafor (amara.okafor@example.com)',
      '  [ok  ] They exist: Kwame Mensah (kwame.mensah@example.com)',
      '  [ok  ] Viewer has exams: gb-final-frca',
      '  [ok  ] Account active: ACTIVE',
      '  [ok  ] Email verified: yes',
      '  [ok  ] Onboarding finished: yes',
      '  [ok  ] Visibility: same-exam',
      '  [ok  ] Not blocked either way: viewer blocked them: no, they blocked viewer: no',
      '  [ok  ] Shared or related exam: Same exam: Final FRCA (gb-final-frca)',
      '  [ok  ] Not partners yet: no active partnership',
      '  [info] Connection request: none',
      "  [ok  ] In Discover pool: among the first 500 on the viewer's exams (shared exams first)",
      '  [info] Score: 56% fair on Final FRCA (gb-final-frca), recommended (minimum 40%)',
      '         exam          90 x  25% =  22.5  Same exam: Final FRCA',
      '         availability  50 x  25% =  12.5  Study days not chosen yet',
      '         subjects      50 x  20% =  10.0  Subjects not chosen yet',
      '         weakAreas     50 x  20% =  10.0  Weak areas not chosen yet',
      '         timezone      10 x  10% =   1.0  11 hours ahead of you',
      '  Answer: visible',
    ]);
  });

  it('keeps a low score visible and says it only stops recommendations', () => {
    const explanation = explainDirection(input({ settings: { ...settings, minimumScore: 59 } }));

    expect(explanation.answer).toBe('visible');
    expect(explanation.score?.recommended).toBe(false);
    expect(explanation.checks.at(-1)?.detail).toBe(
      '56% fair on Final FRCA (gb-final-frca), below the 59% minimum: not recommended on Home, still listed in Discover',
    );
  });

  it.each([
    ['an unknown email', { other: null }, 'hidden: No candidate kwame.mensah@example.com'],
    [
      'an unverified email',
      { other: kwame({ emailVerified: false }) },
      "hidden: Kwame Mensah hasn't verified their email",
    ],
    [
      'unfinished onboarding',
      { other: kwame({ onboardingFinished: false }) },
      "hidden: Kwame Mensah hasn't finished onboarding",
    ],
    [
      'a suspended account',
      { other: kwame({ status: 'SUSPENDED' }) },
      'hidden: Account is SUSPENDED',
    ],
    [
      'invite only',
      {
        other: kwame({
          answers: {
            ...kwame().answers,
            visibility: {
              visibility: 'invite-only',
              showProfession: true,
              showEducationLevel: true,
              showExamDate: true,
            },
          },
        }),
      },
      'hidden: Kwame Mensah chose invite only',
    ],
    [
      'a block',
      { facts: { ...NO_TIES, otherBlockedViewer: true } },
      'hidden: viewer blocked them: no, they blocked viewer: yes',
    ],
    [
      'a partnership',
      { facts: { ...NO_TIES, partnersSince: new Date('2026-12-01T09:00:00Z') } },
      'hidden: Already partners since 2026-12-01: listed in My partners, not Discover',
    ],
    [
      'the pool limit',
      { facts: { ...NO_TIES, inPool: false } },
      "hidden: Not among the first 500 candidates read for the viewer's exams (shared exams first, then related ones, newest first)",
    ],
  ])('names the first reason for %s', (_case, overrides, answer) => {
    expect(explainDirection(input(overrides as Partial<ExplainInput>)).answer).toBe(answer);
  });

  it('gives the first failing check when several fail', () => {
    const other = kwame({ emailVerified: false, onboardingFinished: false });

    const explanation = explainDirection(input({ other }));

    expect(explanation.answer).toBe("hidden: Kwame Mensah hasn't verified their email");
    expect(explanation.checks.filter((check) => check.status === 'fail')).toHaveLength(2);
  });

  it('flags the same exam name under different ids and exams still waiting to be added', () => {
    const viewer = person({
      answers: { exam: { exams: [{ examId: 'gb-plab-1', month: null }] } },
    });
    const other = kwame({
      answers: { exam: { exams: [{ examId: 'ng-plab-1', month: null }] } },
      requestedExams: ['PLAB 2'],
    });

    const shared = explainDirection(input({ viewer, other })).checks.find(
      (check) => check.label === 'Shared or related exam',
    );

    expect(shared).toEqual({
      label: 'Shared or related exam',
      status: 'fail',
      detail:
        'No exam or related exam in common. Viewer: PLAB 1 (gb-plab-1); them: PLAB 1 (ng-plab-1). Same name, different exams: PLAB 1 is gb-plab-1 for the viewer but ng-plab-1 for them. They; still waiting for requested exams: PLAB 2',
    });
  });

  it('passes a related exam when they let people on related exams find them', () => {
    const other = kwame({
      answers: {
        exam: { exams: [{ examId: 'gb-primary-frca', month: null }] },
        visibility: {
          visibility: 'everyone',
          showProfession: true,
          showEducationLevel: true,
          showExamDate: true,
        },
      },
    });

    const explanation = explainDirection(input({ other }));

    expect(explanation.checks.find((c) => c.label === 'Shared or related exam')).toEqual({
      label: 'Shared or related exam',
      status: 'pass',
      detail: "Related exam: Primary FRCA (Anaesthetics) for the viewer's Final FRCA",
    });
    expect(explanation.score?.kind).toBe('category');
    expect(explanation.answer).toBe('visible');
  });

  it('explains a related exam hidden by "Candidates preparing for my exam"', () => {
    const other = kwame({
      answers: { exam: { exams: [{ examId: 'gb-primary-frca', month: null }] } },
    });

    const explanation = explainDirection(input({ other }));

    expect(explanation.answer).toContain('No exam or related exam in common');
    expect(explanation.answer).toContain(
      "Related exam Primary FRCA (Anaesthetics) for the viewer's Final FRCA, but only people on their own exam can find them",
    );
  });

  it('fails a viewer who chose no exam from the catalogue', () => {
    const viewer = person({ answers: { exam: { exams: [] } }, requestedExams: ['MRCP Part 3'] });

    expect(explainDirection(input({ viewer })).answer).toBe(
      'hidden: Viewer chose no exam from the catalogue; still waiting for requested exams: MRCP Part 3',
    );
  });

  it('describes requests without letting them hide anyone', () => {
    const pending = explainDirection(
      input({
        facts: {
          ...NO_TIES,
          latestRequest: {
            sentByViewer: false,
            status: 'PENDING',
            expiresAt: new Date('2026-12-20T00:00:00Z'),
          },
        },
      }),
    );
    const expired = explainDirection(
      input({
        facts: {
          ...NO_TIES,
          latestRequest: { sentByViewer: true, status: 'PENDING', expiresAt: NOW },
        },
      }),
    );

    expect(pending.answer).toBe('visible');
    expect(pending.checks.find((c) => c.label === 'Connection request')?.detail).toBe(
      'Pending, sent to the viewer, until 2026-12-20: listed with Respond',
    );
    expect(expired.checks.find((c) => c.label === 'Connection request')?.detail).toBe(
      "Latest EXPIRED, sent by the viewer: doesn't hide anyone",
    );
  });

  it('says the pool was not checked when it could not run', () => {
    const explanation = explainDirection(input({ facts: { ...NO_TIES, inPool: null } }));

    expect(explanation.checks.find((c) => c.label === 'In Discover pool')).toEqual({
      label: 'In Discover pool',
      status: 'info',
      detail: 'not checked',
    });
    expect(explanation.answer).toBe('visible');
  });
});

describe('parseEmails', () => {
  it('reads two emails after npm’s --, lower case', () => {
    expect(parseEmails(['--', 'Amara.Okafor@Example.com', ' kwame@example.com '])).toEqual([
      'amara.okafor@example.com',
      'kwame@example.com',
    ]);
  });

  it.each([
    [[], 'Give exactly two emails'],
    [['a@example.com'], 'Give exactly two emails'],
    [['a@example.com', 'b@example.com', 'c@example.com'], 'Give exactly two emails'],
    [['a@example.com', 'not-an-email'], 'Not an email: not-an-email'],
    [['a@example.com', 'A@example.com'], 'Give two different emails'],
  ])('refuses %j', (argv, message) => {
    expect(() => parseEmails(argv)).toThrow(message);
  });
});
