import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import { createTestApp, type TestApp } from './support/test-app';

type Operation = { responses: Record<string, { content?: Record<string, { examples?: object }> }> };

let t: TestApp;
let document: OpenAPIObject;

beforeAll(async () => {
  t = await createTestApp();
  document = SwaggerModule.createDocument(t.app, new DocumentBuilder().build());
}, 60_000);

afterAll(async () => {
  await t.app.close();
});

function operation(path: string): Operation {
  const post = (document.paths[`/api/v1/admin/auth/${path}`] as { post?: Operation } | undefined)
    ?.post;
  if (!post) throw new Error(`${path} is not documented`);
  return post;
}

function exampleCodes(path: string, status: string): string[] {
  const content = operation(path).responses[status]?.content?.['application/json'];
  return Object.keys(content?.examples ?? {}).sort();
}

describe('OpenAPI document', () => {
  it('documents every admin auth endpoint with its success status', () => {
    const expected: Record<string, string> = {
      'sign-in': '200',
      'sign-in/verify': '200',
      'sign-in/resend-code': '200',
      refresh: '200',
      'sign-out': '204',
      'password/forgot': '202',
      'password/reset/validate': '200',
      'password/reset': '204',
      'access-requests': '202',
    };
    for (const [path, status] of Object.entries(expected)) {
      expect(Object.keys(operation(path).responses)).toContain(status);
      expect(Object.keys(operation(path).responses)).toContain('429');
    }
  });

  it('lists the contract error codes as examples', () => {
    expect(exampleCodes('sign-in', '401')).toEqual(['INVALID_CREDENTIALS']);
    expect(exampleCodes('sign-in', '403')).toEqual(['ADMIN_ACCESS_DENIED']);
    expect(exampleCodes('sign-in', '423')).toEqual(['ACCOUNT_LOCKED']);
    expect(exampleCodes('sign-in/verify', '400')).toEqual(['CODE_INCORRECT', 'VALIDATION_FAILED']);
    expect(exampleCodes('sign-in/verify', '410')).toEqual(['CHALLENGE_EXPIRED', 'CODE_EXPIRED']);
    expect(exampleCodes('sign-in/resend-code', '429')).toEqual(['RATE_LIMITED', 'RESEND_TOO_SOON']);
    expect(exampleCodes('password/reset', '422')).toEqual(['PASSWORD_POLICY_VIOLATION']);
    expect(exampleCodes('refresh', '401')).toEqual(['UNAUTHENTICATED']);
  });

  it('documents the health endpoints, including the 503 readiness error', () => {
    const paths = document.paths as Record<string, { get?: Operation }>;
    expect(Object.keys(paths['/api/v1/health/live']?.get?.responses ?? {})).toEqual(['200']);
    const ready = paths['/api/v1/health/ready']?.get;
    expect(Object.keys(ready?.responses ?? {}).sort()).toEqual(['200', '503']);
    const examples = ready?.responses['503']?.content?.['application/json']?.examples ?? {};
    expect(Object.keys(examples)).toEqual(['SERVICE_UNAVAILABLE']);
  });

  it('describes the session model returned by verify and refresh', () => {
    const schemas = document.components?.schemas ?? {};
    expect(Object.keys(schemas)).toEqual(
      expect.arrayContaining([
        'AdminSessionDoc',
        'AdministratorDoc',
        'SignInChallengeDoc',
        'ApiErrorEnvelopeDoc',
      ]),
    );
    const verify = operation('sign-in/verify').responses['200']?.content?.['application/json'] as {
      schema?: { properties?: { data?: { $ref?: string } } };
    };
    expect(verify.schema?.properties?.data?.$ref).toBe('#/components/schemas/AdminSessionDoc');
  });

  it('documents the account endpoints used by My profile and Security', () => {
    type Body = { content?: Record<string, { schema?: { properties?: Record<string, object> } }> };
    type Methods = Record<string, Operation & { security?: object[]; requestBody?: Body }>;
    const paths = document.paths as Record<string, Methods>;
    const expected: [string, string, string][] = [
      ['get', 'profile', '200'],
      ['patch', 'profile', '200'],
      ['get', 'sessions', '200'],
      ['delete', 'sessions/{sessionId}', '204'],
      ['post', 'sessions/sign-out-others', '200'],
      ['get', 'sign-in-activity', '200'],
      ['post', 'sign-in-activity/{eventId}/report', '204'],
      ['post', 'password', '200'],
      ['put', 'photo', '200'],
      ['delete', 'photo', '204'],
    ];
    for (const [method, path, status] of expected) {
      const op = paths[`/api/v1/admin/me/${path}`]?.[method];
      if (!op) throw new Error(`${method.toUpperCase()} admin/me/${path} is not documented`);
      expect(Object.keys(op.responses)).toEqual(expect.arrayContaining([status, '401', '429']));
      expect(op.security).toEqual([{ accessToken: [] }]);
    }
    const password = paths['/api/v1/admin/me/password']?.post;
    const examples = (status: string) =>
      Object.keys(
        password?.responses[status]?.content?.['application/json']?.examples ?? {},
      ).sort();
    expect(examples('400')).toEqual(['INVALID_CREDENTIALS', 'VALIDATION_FAILED']);
    expect(examples('422')).toEqual(['PASSWORD_POLICY_VIOLATION']);
    expect(examples('423')).toEqual(['ACCOUNT_LOCKED']);

    const photo = paths['/api/v1/admin/me/photo']?.put;
    const form = photo?.requestBody?.content?.['multipart/form-data'];
    expect(form?.schema?.properties?.photo).toMatchObject({ type: 'string', format: 'binary' });
    const photoExamples = (status: string) =>
      Object.keys(photo?.responses[status]?.content?.['application/json']?.examples ?? {}).sort();
    expect(photoExamples('413')).toEqual(['PHOTO_TOO_LARGE']);
    expect(photoExamples('422')).toEqual(['PHOTO_INVALID']);
    expect(photoExamples('503')).toEqual(['SERVICE_UNAVAILABLE']);
  });

  it('documents the candidate session refresh used by the webapp splash screen', () => {
    type Documented = Operation & {
      tags?: string[];
      security?: Array<Record<string, string[]>>;
      parameters?: Array<{ name: string; in: string; required?: boolean }>;
    };
    const op = (document.paths['/api/v1/auth/refresh'] as { post?: Documented } | undefined)?.post;
    if (!op) throw new Error('POST auth/refresh is not documented');
    expect(op.tags).toEqual(['Candidate authentication']);
    expect(op.security).toEqual([{ candidateRefreshCookie: [] }]);
    expect(Object.keys(op.responses).sort()).toEqual(['200', '401', '403', '429']);
    expect(Object.keys(op.responses['401']?.content?.['application/json']?.examples ?? {})).toEqual(
      ['UNAUTHENTICATED'],
    );
    expect(op.parameters?.filter((p) => p.in === 'header').map((p) => p.name)).toEqual(
      expect.arrayContaining(['Origin', 'X-Request-Id']),
    );
    const schemas = document.components?.schemas ?? {};
    expect(Object.keys(schemas)).toEqual(
      expect.arrayContaining(['CandidateSessionDoc', 'CandidateDoc']),
    );
  });

  it('documents every candidate auth endpoint with its success status and security', () => {
    type Documented = Operation & {
      tags?: string[];
      security?: Array<Record<string, string[]>>;
    };
    const expected: ReadonlyArray<readonly [string, string, string | null]> = [
      ['sign-up', '201', null],
      ['log-in', '200', null],
      ['oauth/google', '200', null],
      ['oauth/firebase', '200', null],
      ['refresh', '200', 'candidateRefreshCookie'],
      ['log-out', '204', 'candidateRefreshCookie'],
      ['email/verify', '200', 'candidateAccessToken'],
      ['email/resend', '200', 'candidateAccessToken'],
      ['password/forgot', '202', null],
      ['password/reset/validate', '200', null],
      ['password/reset', '204', null],
      ['two-step/verify', '200', null],
    ];
    const examples = (op: Documented, status: string) =>
      Object.keys(op.responses[status]?.content?.['application/json']?.examples ?? {}).sort();
    const ops: Record<string, Documented> = {};
    for (const [path, status, scheme] of expected) {
      const op = (document.paths[`/api/v1/auth/${path}`] as { post?: Documented } | undefined)
        ?.post;
      if (!op) throw new Error(`POST auth/${path} is not documented`);
      ops[path] = op;
      expect(op.tags).toEqual(['Candidate authentication']);
      expect(Object.keys(op.responses)).toContain(status);
      if (scheme) expect(JSON.stringify(op.security)).toContain(scheme);
    }
    expect(examples(ops['sign-up'] as Documented, '409')).toEqual(['EMAIL_ALREADY_REGISTERED']);
    expect(examples(ops['log-in'] as Documented, '401')).toEqual(['INVALID_CREDENTIALS']);
    expect(examples(ops['log-in'] as Documented, '429')).toEqual([
      'ACCOUNT_LOCKED',
      'RATE_LIMITED',
    ]);
    expect(examples(ops['email/verify'] as Documented, '400')).toEqual([
      'CODE_INCORRECT',
      'VALIDATION_FAILED',
    ]);
    expect(examples(ops['email/resend'] as Documented, '429')).toEqual(['RESEND_TOO_SOON']);
    expect(examples(ops['password/reset'] as Documented, '410')).toEqual(['RESET_LINK_INVALID']);
    expect(examples(ops['two-step/verify'] as Documented, '401')).toEqual([
      'TWO_STEP_CHALLENGE_INVALID',
    ]);
    expect(examples(ops['two-step/verify'] as Documented, '400')).toEqual([
      'TWO_STEP_CODE_INCORRECT',
      'TWO_STEP_CONFIRMATION_REQUIRED',
      'VALIDATION_FAILED',
    ]);
    // Log in answers either the session or the two-step challenge.
    for (const path of ['log-in', 'oauth/google', 'oauth/firebase']) {
      const ok = JSON.stringify((ops[path] as Documented).responses['200']);
      expect(ok).toContain('CandidateSessionDoc');
      expect(ok).toContain('TwoStepChallengeDoc');
    }
    for (const sso of ['oauth/google', 'oauth/firebase']) {
      expect(examples(ops[sso] as Documented, '409')).toEqual(['SSO_EMAIL_HAS_PASSWORD']);
      expect(examples(ops[sso] as Documented, '401')).toEqual(['SSO_FAILED']);
      expect(examples(ops[sso] as Documented, '503')).toEqual(['SSO_UNAVAILABLE']);
    }

    // Candidate and admin shapes never share a schema name (one would overwrite the other).
    const body = (op: unknown) =>
      JSON.stringify((op as { requestBody?: unknown } | undefined)?.requestBody ?? {});
    expect(body(ops['password/reset'])).toContain('CandidateResetPasswordDto');
    expect(body(ops['oauth/google'])).toContain('CandidateGoogleLogInDto');
    expect(body(document.paths['/api/v1/admin/auth/password/reset']?.post)).toContain(
      '"#/components/schemas/ResetPasswordDto"',
    );
    const schemaNames = Object.keys(document.components?.schemas ?? {});
    const candidateNames = schemaNames.filter((name) => name.startsWith('Candidate'));
    expect(candidateNames).toEqual(
      expect.arrayContaining([
        'CandidateSignUpDto',
        'CandidateLogInDto',
        'CandidateResetPasswordDto',
        'CandidateResetTokenInfoDoc',
        'CandidateVerificationChallengeDoc',
      ]),
    );
  });

  it('documents two-step verification in Settings behind the candidate token', () => {
    type Documented = Operation & { tags?: string[]; security?: unknown[] };
    const routes: ReadonlyArray<readonly [string, 'get' | 'post', string]> = [
      ['account/two-step', 'get', '200'],
      ['account/two-step/setup', 'post', '200'],
      ['account/two-step/setup/confirm', 'post', '200'],
      ['account/two-step/recovery-codes', 'post', '200'],
      ['account/two-step/disable', 'post', '200'],
    ];
    for (const [path, method, status] of routes) {
      const op = (document.paths[`/api/v1/${path}`] as Record<string, Documented> | undefined)?.[
        method
      ];
      if (!op) throw new Error(`${method.toUpperCase()} ${path} is not documented`);
      expect(op.tags).toEqual(['Account settings']);
      expect(Object.keys(op.responses)).toContain(status);
      expect(op.security).toEqual([{ candidateAccessToken: [] }]);
    }
    const confirm = document.paths['/api/v1/account/two-step/setup/confirm']?.post as Documented;
    expect(
      Object.keys(confirm.responses['410']?.content?.['application/json']?.examples ?? {}),
    ).toEqual(['TWO_STEP_SETUP_EXPIRED']);
  });

  it('documents Language & region in Settings behind the candidate token', () => {
    type Documented = Operation & {
      tags?: string[];
      security?: unknown[];
      parameters?: { name: string; in: string }[];
    };
    const path = document.paths['/api/v1/account/preferences'] as
      Record<string, Documented> | undefined;
    for (const method of ['get', 'patch'] as const) {
      const op = path?.[method];
      if (!op) throw new Error(`${method.toUpperCase()} account/preferences is not documented`);
      expect(op.tags).toEqual(['Account settings']);
      expect(Object.keys(op.responses)).toContain('200');
      expect(op.security).toEqual([{ candidateAccessToken: [] }]);
    }
    const patch = path?.patch;
    expect(Object.keys(patch?.responses ?? {})).toEqual(expect.arrayContaining(['400', '403']));
    expect(patch?.parameters?.map((parameter) => parameter.name)).toContain('X-Request-Id');
    const consent = (
      document.paths['/api/v1/account/preferences/consent'] as
        Record<string, Documented> | undefined
    )?.put;
    if (!consent) throw new Error('PUT account/preferences/consent is not documented');
    expect(consent.tags).toEqual(['Account settings']);
    expect(Object.keys(consent.responses)).toEqual(expect.arrayContaining(['200', '400', '403']));
    expect(consent.security).toEqual([{ candidateAccessToken: [] }]);
  });

  it('documents the calendar connections behind the candidate token, but not the callback', () => {
    type Documented = Operation & { tags?: string[]; security?: unknown[] };
    const routes: ReadonlyArray<readonly [string, 'get' | 'post' | 'delete', string]> = [
      ['calendar/connections', 'get', '200'],
      ['calendar/{provider}/connect', 'post', '200'],
      ['calendar/{provider}', 'delete', '200'],
    ];
    for (const [path, method, status] of routes) {
      const op = (document.paths[`/api/v1/${path}`] as Record<string, Documented> | undefined)?.[
        method
      ];
      if (!op) throw new Error(`${method.toUpperCase()} ${path} is not documented`);
      expect(op.tags).toEqual(['Calendars']);
      expect(Object.keys(op.responses)).toContain(status);
      expect(op.security).toEqual([{ candidateAccessToken: [] }]);
    }
    const connect = document.paths['/api/v1/calendar/{provider}/connect']?.post as Documented;
    expect(
      Object.keys(connect.responses['503']?.content?.['application/json']?.examples ?? {}),
    ).toEqual(['CALENDAR_UNAVAILABLE']);
    expect(document.paths['/api/v1/calendar/{provider}/callback']).toBeUndefined();
  });

  it('documents onboarding and the catalogue', () => {
    type Op = Operation & { tags?: string[]; security?: Array<Record<string, string[]>> };
    const op = (path: string, method: 'get' | 'put' | 'post' | 'delete'): Op => {
      const found = (document.paths[`/api/v1/${path}`] as Record<string, Op> | undefined)?.[method];
      if (!found) throw new Error(`${method.toUpperCase()} ${path} is not documented`);
      return found;
    };
    const onboarding: ReadonlyArray<readonly [string, 'get' | 'put' | 'post' | 'delete', string]> =
      [
        ['onboarding', 'get', '200'],
        ['onboarding/steps/welcome', 'put', '200'],
        ['onboarding/steps/location', 'put', '200'],
        ['onboarding/steps/profession', 'put', '200'],
        ['onboarding/steps/exam', 'put', '200'],
        ['onboarding/steps/subjects', 'put', '200'],
        ['onboarding/steps/study-style', 'put', '200'],
        ['onboarding/steps/exam-days', 'put', '200'],
        ['onboarding/steps/visibility', 'put', '200'],
        ['onboarding/steps/{step}/skip', 'post', '200'],
        ['onboarding/restart', 'post', '200'],
        ['onboarding/finish', 'post', '200'],
        ['onboarding/home-intro/seen', 'post', '204'],
        ['onboarding/photo', 'put', '200'],
        ['onboarding/photo', 'delete', '200'],
      ];
    for (const [path, method, status] of onboarding) {
      const documented = op(path, method);
      expect(documented.tags).toEqual(['Candidate onboarding']);
      expect(Object.keys(documented.responses)).toEqual(expect.arrayContaining([status, '401']));
      expect(JSON.stringify(documented.security)).toContain('candidateAccessToken');
    }
    const examples = (documented: Op, status: string) =>
      Object.keys(
        documented.responses[status]?.content?.['application/json']?.examples ?? {},
      ).sort();
    expect(examples(op('onboarding/steps/location', 'put'), '422')).toEqual([
      'ONBOARDING_INVALID_ANSWER',
    ]);
    // Finish re-checks the onboarding exam against Where you are, which may have changed.
    expect(examples(op('onboarding/finish', 'post'), '422')).toEqual([
      'ONBOARDING_INCOMPLETE',
      'ONBOARDING_INVALID_ANSWER',
    ]);
    expect(examples(op('onboarding/photo', 'put'), '415')).toEqual(['PHOTO_UNSUPPORTED_TYPE']);

    for (const path of [
      'catalogue/countries',
      'catalogue/countries/{code}/regions',
      'catalogue/profession-categories',
      'catalogue/professions',
      'catalogue/professions/{id}',
      'catalogue/education-levels',
      'catalogue/exams',
      'catalogue/languages',
    ]) {
      const documented = op(path, 'get');
      expect(documented.tags).toEqual(['Catalogue']);
      expect(Object.keys(documented.responses)).toContain('200');
    }
    for (const path of ['catalogue/professions/requests', 'catalogue/exams/requests']) {
      expect(Object.keys(op(path, 'post').responses)).toEqual(
        expect.arrayContaining(['202', '401']),
      );
    }
  });

  it('documents the Exam directory and My exams', () => {
    type Method = 'get' | 'post' | 'put' | 'delete';
    type Op = Operation & { tags?: string[]; security?: Array<Record<string, string[]>> };
    const op = (path: string, method: Method): Op => {
      const found = (document.paths[`/api/v1/${path}`] as Record<string, Op> | undefined)?.[method];
      if (!found) throw new Error(`${method.toUpperCase()} ${path} is not documented`);
      return found;
    };
    const routes: ReadonlyArray<readonly [string, Method, string, string]> = [
      ['exams/filters', 'get', '200', 'Exam directory'],
      ['exams', 'get', '200', 'Exam directory'],
      ['exams/{id}', 'get', '404', 'Exam directory'],
      ['me/exams', 'get', '200', 'My exams'],
      ['me/exams', 'post', '422', 'My exams'],
      ['me/exams/{examId}', 'get', '404', 'My exams'],
      ['me/exams/{examId}', 'delete', '409', 'My exams'],
      ['me/exams/{examId}/subjects', 'put', '200', 'My exams'],
    ];
    for (const [path, method, status, tag] of routes) {
      const documented = op(path, method);
      expect(documented.tags).toEqual([tag]);
      expect(Object.keys(documented.responses)).toEqual(expect.arrayContaining([status, '401']));
      expect(JSON.stringify(documented.security)).toContain('candidateAccessToken');
    }
    const examples = (documented: Op, status: string) =>
      Object.keys(documented.responses[status]?.content?.['application/json']?.examples ?? {});
    expect(examples(op('me/exams', 'post'), '422')).toEqual(['MY_EXAMS_LIMIT']);
    expect(examples(op('me/exams/{examId}', 'delete'), '409')).toEqual(['MY_EXAMS_LAST_EXAM']);
    expect(Object.keys(document.components?.schemas ?? {})).toEqual(
      expect.arrayContaining(['DirectoryExamDoc', 'DirectoryExamDetailDoc', 'MyExamDoc']),
    );
  });

  it('documents the Home figures', () => {
    type Op = Operation & { tags?: string[]; security?: Array<Record<string, string[]>> };
    const documented = (document.paths['/api/v1/home'] as Record<string, Op> | undefined)?.get;
    if (!documented) throw new Error('GET home is not documented');
    expect(documented.tags).toEqual(['Home']);
    expect(Object.keys(documented.responses)).toEqual(expect.arrayContaining(['200', '401']));
    expect(JSON.stringify(documented.security)).toContain('candidateAccessToken');
    expect(Object.keys(document.components?.schemas ?? {})).toEqual(
      expect.arrayContaining(['HomeDoc']),
    );
  });

  it('documents account deactivation and Users › All users', () => {
    type Method = 'get' | 'post' | 'delete';
    type Op = Operation & { tags?: string[]; security?: Array<Record<string, string[]>> };
    const op = (path: string, method: Method): Op => {
      const found = (document.paths[`/api/v1/${path}`] as Record<string, Op> | undefined)?.[method];
      if (!found) throw new Error(`${method.toUpperCase()} ${path} is not documented`);
      return found;
    };
    const examples = (documented: Op, status: string) =>
      Object.keys(
        documented.responses[status]?.content?.['application/json']?.examples ?? {},
      ).sort();

    const candidateRoutes: ReadonlyArray<readonly [Method, string]> = [
      ['get', '200'],
      ['post', '201'],
      ['delete', '204'],
    ];
    for (const [method, status] of candidateRoutes) {
      const documented = op('account/deactivation-request', method);
      expect(documented.tags).toEqual(['Account deactivation']);
      expect(Object.keys(documented.responses)).toEqual(expect.arrayContaining([status, '401']));
      expect(JSON.stringify(documented.security)).toContain('candidateAccessToken');
    }
    expect(document.paths['/api/v1/auth/account/delete']).toBeUndefined();
    expect(examples(op('auth/log-in', 'post'), '403')).toEqual(
      expect.arrayContaining(['ACCOUNT_BLOCKED']),
    );

    const adminRoutes: ReadonlyArray<readonly [string, Method, string]> = [
      ['admin/users', 'get', '200'],
      ['admin/users/filters', 'get', '200'],
      ['admin/users/deactivation-requests', 'get', '200'],
      ['admin/users/{id}', 'get', '404'],
      ['admin/users/{id}/actions', 'post', '201'],
      ['admin/users/actions/{challengeId}/resend', 'post', '200'],
      ['admin/users/actions/{challengeId}/confirm', 'post', '200'],
      ['admin/users/{id}/contact', 'delete', '204'],
      ['admin/users/{id}/deactivation-request/decline', 'post', '204'],
    ];
    for (const [path, method, status] of adminRoutes) {
      const documented = op(path, method);
      expect(documented.tags).toEqual(['Admin users']);
      expect(Object.keys(documented.responses)).toEqual(
        expect.arrayContaining([status, '401', '403']),
      );
      expect(JSON.stringify(documented.security)).toContain('accessToken');
    }
    const confirm = op('admin/users/actions/{challengeId}/confirm', 'post');
    expect(examples(confirm, '400')).toEqual([
      'CODE_EXPIRED',
      'CODE_INCORRECT',
      'VALIDATION_FAILED',
    ]);
    expect(examples(confirm, '423')).toEqual(['ACCOUNT_LOCKED']);
    expect(examples(op('admin/users/{id}/actions', 'post'), '409')).toEqual([
      'DEACTIVATION_BLOCKED',
      'NO_DEACTIVATION_REQUEST',
      'TWO_STEP_NOT_ON',
      'USER_ACTION_NOT_ALLOWED',
    ]);
    expect(Object.keys(document.components?.schemas ?? {})).toEqual(
      expect.arrayContaining([
        'AdminUserListDoc',
        'AdminUserProfileDoc',
        'AdminDeactivationRequestDoc',
        'DeactivationRequestDoc',
      ]),
    );
  });
  it('documents Admin users, Roles & permissions and the Audit log behind the admin token', () => {
    type Op = Operation & { tags?: string[]; security?: Array<Record<string, string[]>> };
    const op = (path: string, method: 'get' | 'post' | 'patch') => {
      const found = (document.paths[`/api/v1/${path}`] as Record<string, Op> | undefined)?.[method];
      if (!found) throw new Error(`${method.toUpperCase()} ${path} is not documented`);
      return found;
    };
    const routes: Array<[string, 'get' | 'post' | 'patch', string, string]> = [
      ['admin/administrators', 'get', '200', 'Admin administrators'],
      ['admin/administrators/invitations', 'post', '409', 'Admin administrators'],
      ['admin/administrators/{id}', 'get', '404', 'Admin administrators'],
      ['admin/administrators/{id}/role', 'post', '409', 'Admin administrators'],
      ['admin/administrators/{id}/suspend', 'post', '409', 'Admin administrators'],
      ['admin/administrators/{id}/reactivate', 'post', '409', 'Admin administrators'],
      ['admin/administrators/{id}/remove', 'post', '409', 'Admin administrators'],
      ['admin/administrators/{id}/invitation/resend', 'post', '200', 'Admin administrators'],
      ['admin/administrators/{id}/invitation/revoke', 'post', '204', 'Admin administrators'],
      ['admin/team/challenges/{challengeId}/confirm', 'post', '423', 'Admin administrators'],
      ['admin/team/challenges/{challengeId}/resend', 'post', '429', 'Admin administrators'],
      ['admin/roles', 'get', '200', 'Admin roles'],
      ['admin/roles', 'post', '201', 'Admin roles'],
      ['admin/roles/catalogue', 'get', '200', 'Admin roles'],
      ['admin/roles/{id}', 'get', '404', 'Admin roles'],
      ['admin/roles/{id}', 'patch', '409', 'Admin roles'],
      ['admin/roles/{id}/delete', 'post', '409', 'Admin roles'],
      ['admin/audit-logs', 'get', '200', 'Admin audit log'],
      ['admin/audit-logs/filters', 'get', '200', 'Admin audit log'],
      ['admin/audit-logs/export', 'get', '200', 'Admin audit log'],
      ['admin/audit-logs/{id}', 'get', '404', 'Admin audit log'],
    ];
    for (const [path, method, status, tag] of routes) {
      const documented = op(path, method);
      expect(documented.tags).toEqual([tag]);
      expect(Object.keys(documented.responses)).toEqual(
        expect.arrayContaining([status, '401', '403']),
      );
      expect(JSON.stringify(documented.security)).toContain('accessToken');
    }
    // Accepting an invitation is public: the emailed token is the only credential.
    for (const path of ['invitations/validate', 'invitations/accept']) {
      expect(Object.keys(operation(path).responses)).toEqual(
        expect.arrayContaining(['410', '429']),
      );
      expect((operation(path) as Op).security).toBeUndefined();
    }
  });

  it('documents admin Feed under its own tag, behind the admin token', () => {
    type Op = Operation & { tags?: string[]; security?: Array<Record<string, string[]>> };
    const op = (path: string, method: 'get' | 'post') =>
      (document.paths[`/api/v1/${path}`] as Record<string, Op> | undefined)?.[method] as Op;
    const routes: Array<[string, 'get' | 'post', string]> = [
      ['admin/feed/summary', 'get', '200'],
      ['admin/feed/filters', 'get', '200'],
      ['admin/feed/content', 'get', '200'],
      ['admin/feed/content/{id}', 'get', '404'],
      ['admin/feed/content/{id}/decision', 'post', '409'],
      ['admin/feed/content/{id}/{action}', 'post', '409'],
      ['admin/feed/comments', 'get', '200'],
      ['admin/feed/comments/{id}', 'get', '404'],
      ['admin/feed/comments/{id}/decision', 'post', '200'],
      ['admin/feed/comments/{id}/{action}', 'post', '409'],
      ['admin/feed/photos', 'get', '200'],
      ['admin/feed/photos/{id}', 'get', '404'],
      ['admin/feed/photos/{id}/decision', 'post', '200'],
      ['admin/feed/photos/{id}/{action}', 'post', '409'],
      ['admin/feed/collections', 'get', '200'],
      ['admin/feed/collections/{id}', 'get', '404'],
      ['admin/feed/collections/{id}/{action}', 'post', '409'],
      ['admin/feed/posting-access', 'get', '200'],
      ['admin/feed/posting-access', 'post', '200'],
      ['admin/feed/posting-access/{id}/end-date', 'post', '409'],
      ['admin/feed/posting-access/{id}/restore', 'post', '409'],
      ['admin/feed/activity', 'get', '200'],
      ['admin/feed/challenges/{id}/confirm', 'post', '423'],
      ['admin/feed/challenges/{id}/resend', 'post', '429'],
    ];
    for (const [path, method, status] of routes) {
      const documented = op(path, method);
      expect(documented.tags).toEqual(['Admin feed']);
      expect(Object.keys(documented.responses)).toEqual(
        expect.arrayContaining([status, '401', '403']),
      );
      expect(JSON.stringify(documented.security)).toContain('accessToken');
    }
    // Posts and reels go live at once: nothing to approve or decline.
    expect(document.paths['/api/v1/admin/feed/content/{id}/approve']).toBeUndefined();
    expect(document.paths['/api/v1/admin/feed/content/{id}/decline']).toBeUndefined();
    expect(Object.keys(document.components?.schemas ?? {})).toEqual(
      expect.arrayContaining([
        'FeedContentPageDoc',
        'FeedContentDoc',
        'FeedAccessPageDoc',
        'FeedActivityPageDoc',
        'FeedChallengeWrapDoc',
        'FeedChangeDoc',
        'FeedCollectionPageDoc',
        'FeedCollectionDoc',
      ]),
    );
    // Collections: remove, rename, dismiss and restore, with a reason and a title to rename.
    const collectionAction = op('admin/feed/collections/{id}/{action}', 'post') as Op & {
      parameters?: { name: string; schema?: { enum?: string[] } }[];
      responses: Record<string, unknown>;
    };
    expect(
      collectionAction.parameters?.find((parameter) => parameter.name === 'action')?.schema?.enum,
    ).toEqual(['dismiss', 'rename', 'remove', 'restore']);
    expect(Object.keys(collectionAction.responses)).toEqual(
      expect.arrayContaining(['200', '400', '404', '409']),
    );
    expect(JSON.stringify(document.components?.schemas?.CollectionChangeDto)).toContain('title');
    // Candidates report collections at the same endpoint as posts and comments.
    const reportType = JSON.stringify(document.components?.schemas?.FeedReportDto);
    expect(reportType).toContain('collection');
  });
});

describe('legal documents', () => {
  type Op = Operation & { tags?: string[]; security?: unknown[] };
  const op = (path: string, method: 'get' | 'put' | 'post'): Op => {
    const found = (document.paths[`/api/v1/${path}`] as Record<string, Op> | undefined)?.[method];
    if (!found) throw new Error(`${method.toUpperCase()} ${path} is not documented`);
    return found;
  };

  it('documents the public reads without a token, with 304 for an unchanged copy', () => {
    for (const path of ['legal', 'legal/{key}']) {
      const read = op(path, 'get');
      expect(read.tags).toEqual(['Legal documents']);
      expect(read.security).toBeUndefined();
      expect(Object.keys(read.responses)).toEqual(expect.arrayContaining(['200', '304', '429']));
    }
    expect(Object.keys(op('legal/{key}', 'get').responses)).toContain('404');
  });

  it('documents the admin routes behind the admin token', () => {
    const routes: ReadonlyArray<readonly [string, 'get' | 'put' | 'post', readonly string[]]> = [
      ['admin/legal', 'get', ['200', '401', '403']],
      ['admin/legal/{key}', 'get', ['200', '404']],
      ['admin/legal/{key}/draft', 'put', ['200', '400', '409', '413']],
      ['admin/legal/{key}/publish', 'post', ['200', '409']],
      ['admin/legal/challenges/{challengeId}/confirm', 'post', ['200', '400', '410', '423']],
      ['admin/legal/challenges/{challengeId}/resend', 'post', ['200', '429']],
      ['admin/legal/{key}/versions', 'get', ['200']],
      ['admin/legal/{key}/versions/{version}', 'get', ['200', '404']],
      ['admin/legal/{key}/versions/{version}/restore', 'post', ['200', '409']],
    ];
    for (const [path, method, statuses] of routes) {
      const documented = op(path, method);
      expect(documented.tags).toEqual(['Admin legal documents']);
      expect(Object.keys(documented.responses)).toEqual(expect.arrayContaining([...statuses]));
      expect(documented.security).toEqual([{ accessToken: [] }]);
    }
  });
});
