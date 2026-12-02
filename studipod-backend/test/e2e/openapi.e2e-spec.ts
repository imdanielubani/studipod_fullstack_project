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
});
