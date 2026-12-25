import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { LightMyRequestResponse } from 'fastify';
import sharp from 'sharp';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { EmailContentService } from '../../src/modules/email/email-content.service';
import {
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  seedAdministrator,
  TEST_MEDIA_URL,
  WEBAPP_ORIGIN,
  type TestApp,
} from './support/test-app';

const API = '/api/v1';
const ADMIN = 'grace.hopper@studipod.com';
const VIEWER = 'katherine.johnson@studipod.com';
const PASSWORD = 'violet-harbour-lantern-92';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };

let t: TestApp;

function call(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  token?: string,
  body?: Record<string, unknown>,
  origin = DASHBOARD_ORIGIN,
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: {
      origin,
      'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { payload: body }),
  });
}
const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;
const errorOf = (response: LightMyRequestResponse) =>
  response.json<{
    error: { code: string; meta?: Record<string, unknown>; details?: { field: string }[] };
  }>().error;

async function signIn(email: string): Promise<string> {
  const challenge = await call('POST', '/admin/auth/sign-in', undefined, {
    email,
    password: PASSWORD,
  });
  expect(challenge.statusCode).toBe(200);
  const verified = await call('POST', '/admin/auth/sign-in/verify', undefined, {
    challengeId: data<{ challengeId: string }>(challenge).challengeId,
    code: t.email.lastCodeFor(email),
  });
  expect(verified.statusCode).toBe(200);
  return data<{ accessToken: string }>(verified).accessToken;
}

async function roleWith(key: string, permissions: string[]): Promise<string> {
  const role = await t.prisma.role.upsert({
    where: { key },
    create: { key, name: key, description: 'Test role' },
    update: {},
  });
  await t.prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
  const found = await t.prisma.permission.findMany({ where: { key: { in: permissions } } });
  await t.prisma.rolePermission.createMany({
    data: found.map((permission) => ({ roleId: role.id, permissionId: permission.id })),
  });
  return key;
}

/** A multipart/form-data body with one file, as a browser would send it. */
function upload(field: string, file: Buffer): { payload: Buffer; contentType: string } {
  const boundary = `----studipod${Math.random().toString(16).slice(2)}`;
  return {
    payload: Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="image.png"\r\nContent-Type: image/png\r\n\r\n`,
      ),
      file,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

function putImage(path: string, token: string, file: Buffer): Promise<LightMyRequestResponse> {
  const { payload, contentType } = upload('image', file);
  return t.app.inject({
    method: 'PUT',
    url: `${API}${path}`,
    headers: {
      origin: DASHBOARD_ORIGIN,
      authorization: `Bearer ${token}`,
      'content-type': contentType,
    },
    payload,
  });
}

const png = (width: number, height: number): Promise<Buffer> =>
  sharp({ create: { width, height, channels: 4, background: { r: 40, g: 120, b: 220, alpha: 1 } } })
    .png()
    .toBuffer();

const BRANDING = {
  colors: {
    page: '#7C3AED',
    header: '#ffffff',
    banner: '#f5f3ff',
    accent: '#6d28d9',
    footer: '#1e1b4b',
  },
  showBanner: false,
  contact: {
    heading: 'Questions?',
    supportEmail: 'Help@StudiPod.com',
    phoneLabel: 'Contact Center',
    phone: '0201 330 3366',
    buttonLabel: 'Write to us',
    buttonUrl: 'mailto:help@studipod.com',
  },
  socials: [{ platform: 'instagram', url: 'https://www.instagram.com/studipod' }],
  footerText: 'StudiPod, Lagos',
};

interface TemplateDetail {
  key: string;
  customised: boolean;
  updatedBy: string | null;
  variables: { name: string }[];
  fields: { key: string; value: string; defaultValue: string; maxLength: number }[];
}

let token: string;

beforeAll(async () => {
  t = await createTestApp();
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
  t.app.get(EmailContentService).invalidate();
  await seedAdministrator(t, {
    email: ADMIN,
    password: PASSWORD,
    firstName: 'Daniel',
    lastName: 'Ubani',
  });
  token = await signIn(ADMIN);
});

describe('Email templates', () => {
  it('lists every email and returns one with its fields and placeholders', async () => {
    const list = data<{ key: string; audience: string; customised: boolean }[]>(
      await call('GET', '/admin/email-templates', token),
    );
    expect(list).toHaveLength(73);
    expect(list[0]).toMatchObject({
      key: 'candidate.verify-email',
      audience: 'candidate',
      customised: false,
    });
    expect(list.filter((item) => item.audience === 'staff')).toHaveLength(9);

    const detail = data<TemplateDetail>(
      await call('GET', '/admin/email-templates/staff.sign-in-code', token),
    );
    expect(detail.variables.map((v) => v.name)).toEqual(['firstName', 'code', 'minutes']);
    expect(detail.fields.find((f) => f.key === 'subject')).toMatchObject({
      value: '{{code}} is your StudiPod Admin sign-in code',
      maxLength: 200,
    });

    const missing = await call('GET', '/admin/email-templates/staff.nope', token);
    expect(missing.statusCode).toBe(404);
  });

  it('saves wording that the next email uses, then resets it', async () => {
    const saved = await call('PUT', '/admin/email-templates/staff.sign-in-code', token, {
      fields: { subject: 'Code {{code}} for StudiPod', heading: 'Welcome back {{firstName}}' },
    });
    expect(saved.statusCode).toBe(200);
    expect(data<TemplateDetail>(saved)).toMatchObject({
      customised: true,
      updatedBy: 'Daniel Ubani',
    });

    await call('POST', '/admin/auth/sign-in', undefined, { email: ADMIN, password: PASSWORD });
    const sent = t.email.to(ADMIN).at(-1);
    expect(sent?.subject).toMatch(/^Code \d{6} for StudiPod$/);
    expect(sent?.html).toContain('Welcome back Daniel');

    const row = await t.prisma.emailTemplateOverride.findUnique({
      where: { key: 'staff.sign-in-code' },
    });
    expect(row?.fields).toEqual({
      subject: 'Code {{code}} for StudiPod',
      heading: 'Welcome back {{firstName}}',
    });

    // Putting a field back to the default stores nothing for it.
    const back = await call('PUT', '/admin/email-templates/staff.sign-in-code', token, {
      fields: { heading: 'Your sign-in code' },
    });
    expect(data<TemplateDetail>(back).customised).toBe(true);
    const fewer = await t.prisma.emailTemplateOverride.findUnique({
      where: { key: 'staff.sign-in-code' },
    });
    expect(fewer?.fields).toEqual({ subject: 'Code {{code}} for StudiPod' });

    const reset = await call('DELETE', '/admin/email-templates/staff.sign-in-code', token);
    expect(data<TemplateDetail>(reset).customised).toBe(false);
    await call('POST', '/admin/auth/sign-in', undefined, { email: ADMIN, password: PASSWORD });
    expect(t.email.to(ADMIN).at(-1)?.subject).toMatch(
      /^\d{6} is your StudiPod Admin sign-in code$/,
    );

    const audit = await t.prisma.auditLog.findMany({
      where: { action: { startsWith: 'admin.emails.' } },
      orderBy: { createdAt: 'asc' },
    });
    expect(audit.map((entry) => entry.action)).toEqual([
      'admin.emails.template_updated',
      'admin.emails.template_updated',
      'admin.emails.template_reset',
    ]);
  });

  it('refuses unknown placeholders, empty required fields and unknown fields', async () => {
    const unknown = await call('PUT', '/admin/email-templates/candidate.verify-email', token, {
      fields: { intro: 'Hello {{lastName}}' },
    });
    expect(unknown.statusCode).toBe(400);
    expect(errorOf(unknown)).toMatchObject({
      code: 'EMAIL_TEMPLATE_INVALID',
      meta: { field: 'intro', problem: 'UNKNOWN_VARIABLE', variable: 'lastName' },
    });

    const empty = await call('PUT', '/admin/email-templates/candidate.verify-email', token, {
      fields: { subject: '   ' },
    });
    expect(errorOf(empty).meta).toMatchObject({ field: 'subject', problem: 'REQUIRED' });

    const field = await call('PUT', '/admin/email-templates/candidate.verify-email', token, {
      fields: { colour: 'red' },
    });
    expect(errorOf(field).meta).toMatchObject({ field: 'colour', problem: 'UNKNOWN_FIELD' });

    const shape = await call('PUT', '/admin/email-templates/candidate.verify-email', token, {
      fields: { subject: 42 },
    });
    expect(errorOf(shape).code).toBe('VALIDATION_FAILED');
  });

  it('previews drafts without saving and sends a test email to me', async () => {
    const preview = await call(
      'POST',
      '/admin/email-templates/candidate.verify-email/preview',
      token,
      {
        fields: { heading: 'Nearly there, {{firstName}}' },
        branding: BRANDING,
      },
    );
    expect(preview.statusCode).toBe(200);
    const rendered = data<{ subject: string; html: string; text: string }>(preview);
    expect(rendered.subject).toBe('482913 is your StudiPod verification code');
    expect(rendered.html).toContain('Nearly there, Chiamaka');
    expect(rendered.html).toContain('#7c3aed');
    expect(rendered.html).not.toContain('banner-candidate.png');
    expect(rendered.text).toContain('Contact Center: 0201 330 3366');
    expect(await t.prisma.emailTemplateOverride.count()).toBe(0);
    expect(await t.prisma.emailBranding.count()).toBe(0);

    const badBranding = await call(
      'POST',
      '/admin/email-templates/candidate.verify-email/preview',
      token,
      {
        branding: { ...BRANDING, colors: { ...BRANDING.colors, page: 'purple' } },
      },
    );
    expect(errorOf(badBranding).code).toBe('VALIDATION_FAILED');

    const sent = await call('POST', '/admin/email-templates/staff.action-code/test', token, {
      fields: { heading: 'Check this one' },
    });
    expect(sent.statusCode).toBe(200);
    expect(data<{ sentTo: string }>(sent)).toEqual({ sentTo: ADMIN });
    const test = t.email.to(ADMIN).at(-1);
    expect(test?.subject).toBe('[Test] 731205 is your StudiPod Admin confirmation code');
    expect(test?.html).toContain('Check this one');
  });
});

describe('Email branding', () => {
  it('starts from the defaults, saves, and the next email and the webapp use it', async () => {
    const defaults = data<{
      customised: boolean;
      colors: { page: string };
      contact: { phone: string; supportEmail: string; buttonUrl: string };
      logo: { custom: boolean; url: string };
    }>(await call('GET', '/admin/email-branding/candidate', token));
    expect(defaults).toMatchObject({
      customised: false,
      colors: { page: '#2563eb' },
      contact: { phone: '02013303366', supportEmail: 'support@studipod.com' },
      logo: { custom: false },
    });
    expect(defaults.contact.buttonUrl).toMatch(/\/help\/contact$/);

    const saved = await call('PUT', '/admin/email-branding/candidate', token, BRANDING);
    expect(saved.statusCode).toBe(200);
    expect(
      data<{ colors: { page: string }; contact: { supportEmail: string }; updatedBy: string }>(
        saved,
      ),
    ).toMatchObject({
      colors: { page: '#7c3aed' },
      contact: { supportEmail: 'help@studipod.com' },
      updatedBy: 'Daniel Ubani',
    });

    const user = await t.prisma.user.create({
      data: {
        email: 'chiamaka@example.com',
        firstName: 'Chiamaka',
        lastName: 'Eze',
        emailVerifiedAt: new Date(),
      },
    });
    const session = await t.app
      .get(CandidateSessionService)
      .start(user, CONTEXT, { persistent: true });
    const contact = await call(
      'GET',
      '/support/contact',
      session.view.accessToken,
      undefined,
      WEBAPP_ORIGIN,
    );
    expect(data(contact)).toEqual({
      supportEmail: 'help@studipod.com',
      phoneLabel: 'Contact Center',
      phone: '0201 330 3366',
    });
    // Visitors who aren't signed in get the support email only.
    const visitor = await call(
      'GET',
      '/support/contact/public',
      undefined,
      undefined,
      WEBAPP_ORIGIN,
    );
    expect(visitor.statusCode).toBe(200);
    expect(data(visitor)).toEqual({ supportEmail: 'help@studipod.com' });

    const preview = data<{ html: string }>(
      await call('POST', '/admin/email-templates/candidate.account-reopened/preview', token, {}),
    );
    expect(preview.html).toContain('#7c3aed');
    expect(preview.html).toContain('https://www.instagram.com/studipod');

    // Staff emails keep their own branding.
    const staff = data<{ colors: { page: string } }>(
      await call('GET', '/admin/email-branding/staff', token),
    );
    expect(staff.colors.page).not.toBe('#7c3aed');
  });

  it('refuses bad colours, links, phone numbers and repeated social networks', async () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ ...BRANDING, colors: { ...BRANDING.colors, accent: '#12345' } }, 'colors'],
      [
        { ...BRANDING, contact: { ...BRANDING.contact, buttonUrl: 'javascript:alert(1)' } },
        'contact',
      ],
      [{ ...BRANDING, contact: { ...BRANDING.contact, buttonUrl: '' } }, 'contact'],
      [{ ...BRANDING, contact: { ...BRANDING.contact, phone: 'call me' } }, 'contact'],
      [{ ...BRANDING, socials: [{ platform: 'myspace', url: 'https://myspace.com' }] }, 'socials'],
      [{ ...BRANDING, socials: [{ platform: 'x', url: 'ftp://x.com' }] }, 'socials'],
    ];
    for (const [body, field] of cases) {
      const response = await call('PUT', '/admin/email-branding/candidate', token, body);
      expect(response.statusCode).toBe(400);
      expect(errorOf(response).details?.[0]?.field.startsWith(field)).toBe(true);
    }
    const twice = await call('PUT', '/admin/email-branding/candidate', token, {
      ...BRANDING,
      socials: [
        { platform: 'x', url: 'https://x.com/a' },
        { platform: 'x', url: 'https://x.com/b' },
      ],
    });
    expect(errorOf(twice).details).toEqual([{ field: 'socials', issue: 'unique' }]);

    // An empty button label hides the button, so no link is needed.
    const noButton = await call('PUT', '/admin/email-branding/candidate', token, {
      ...BRANDING,
      contact: { ...BRANDING.contact, buttonLabel: '', buttonUrl: '' },
    });
    expect(noButton.statusCode).toBe(200);

    expect((await call('GET', '/admin/email-branding/partners', token)).statusCode).toBe(404);
  });

  it('uploads, replaces and removes the logo and banner', async () => {
    const logo = await putImage('/admin/email-branding/staff/logo', token, await png(600, 120));
    expect(logo.statusCode).toBe(200);
    const withLogo = data<{ logo: { custom: boolean; url: string } }>(logo);
    expect(withLogo.logo.custom).toBe(true);
    expect(withLogo.logo.url.startsWith(`${TEST_MEDIA_URL}/email/staff/logo-`)).toBe(true);
    const firstKey = [...t.storage.objects.keys()][0];

    await putImage('/admin/email-branding/staff/logo', token, await png(800, 200));
    expect(t.storage.objects.size).toBe(1);
    expect(t.storage.objects.has(firstKey ?? '')).toBe(false);

    const preview = data<{ html: string }>(
      await call('POST', '/admin/email-templates/staff.sign-in-code/preview', token, {}),
    );
    expect(preview.html).toContain(`${TEST_MEDIA_URL}/email/staff/logo-`);

    const small = await putImage('/admin/email-branding/staff/banner', token, await png(400, 100));
    expect(small.statusCode).toBe(400);
    expect(errorOf(small)).toMatchObject({
      code: 'IMAGE_INVALID',
      meta: { problem: 'TOO_SMALL', minWidth: 600, minHeight: 180 },
    });
    const notImage = await putImage(
      '/admin/email-branding/staff/banner',
      token,
      Buffer.from('hello'),
    );
    expect(errorOf(notImage).meta).toMatchObject({ problem: 'NOT_AN_IMAGE' });

    const banner = await putImage(
      '/admin/email-branding/staff/banner',
      token,
      await png(1600, 600),
    );
    expect(data<{ banner: { custom: boolean } }>(banner).banner.custom).toBe(true);
    const stored = [...t.storage.objects.values()].find((object) => object.key.includes('banner-'));
    expect(stored?.contentType).toBe('image/jpeg');

    const removed = await call('DELETE', '/admin/email-branding/staff/logo', token);
    expect(data<{ logo: { custom: boolean; url: string } }>(removed).logo).toMatchObject({
      custom: false,
    });
    expect(data<{ logo: { url: string } }>(removed).logo.url).toMatch(
      /\/logos\/studipod-logo\.png$/,
    );
    expect(t.storage.objects.size).toBe(1);

    t.storage.configured = false;
    const unavailable = await putImage(
      '/admin/email-branding/staff/logo',
      token,
      await png(600, 120),
    );
    expect(unavailable.statusCode).toBe(503);
    expect(errorOf(unavailable).code).toBe('STORAGE_UNAVAILABLE');
  });
});

describe('Email settings permissions', () => {
  it('lets emails.view read but not change, and refuses everyone else', async () => {
    const role = await roleWith('email-viewer', ['emails.view']);
    await seedAdministrator(t, { email: VIEWER, password: PASSWORD, roles: [role] });
    const viewer = await signIn(VIEWER);
    expect((await call('GET', '/admin/email-templates', viewer)).statusCode).toBe(200);
    expect((await call('GET', '/admin/email-branding/staff', viewer)).statusCode).toBe(200);
    expect(
      (await call('POST', '/admin/email-templates/staff.sign-in-code/preview', viewer, {}))
        .statusCode,
    ).toBe(200);
    for (const [method, path, body] of [
      ['PUT', '/admin/email-templates/staff.sign-in-code', { fields: { heading: 'Hi' } }],
      ['DELETE', '/admin/email-templates/staff.sign-in-code', undefined],
      ['POST', '/admin/email-templates/staff.sign-in-code/test', {}],
      ['PUT', '/admin/email-branding/staff', BRANDING],
      ['DELETE', '/admin/email-branding/staff/logo', undefined],
    ] as const) {
      const response = await call(method, path, viewer, body);
      expect(response.statusCode).toBe(403);
    }

    const nobody = await roleWith('nobody', ['dashboard.view']);
    await seedAdministrator(t, {
      email: 'no.emails@studipod.com',
      password: PASSWORD,
      roles: [nobody],
    });
    const other = await signIn('no.emails@studipod.com');
    expect((await call('GET', '/admin/email-templates', other)).statusCode).toBe(403);
    expect((await call('GET', '/admin/email-templates', undefined)).statusCode).toBe(401);
  });
});

describe('Email settings in the OpenAPI document', () => {
  it('documents every endpoint under its tag, with its errors', () => {
    const document = SwaggerModule.createDocument(t.app, new DocumentBuilder().build());
    const expected: Record<string, string[]> = {
      '/api/v1/admin/email-templates': ['get'],
      '/api/v1/admin/email-templates/{key}': ['get', 'put', 'delete'],
      '/api/v1/admin/email-templates/{key}/preview': ['post'],
      '/api/v1/admin/email-templates/{key}/test': ['post'],
      '/api/v1/admin/email-branding/{audience}': ['get', 'put'],
      '/api/v1/admin/email-branding/{audience}/logo': ['put', 'delete'],
      '/api/v1/admin/email-branding/{audience}/banner': ['put', 'delete'],
      '/api/v1/support/contact': ['get'],
      '/api/v1/support/contact/public': ['get'],
    };
    for (const [path, methods] of Object.entries(expected)) {
      const item = document.paths[path] as
        Record<string, { tags?: string[]; responses: object }> | undefined;
      expect(item).toBeDefined();
      for (const method of methods) {
        const operation = item?.[method];
        expect(operation?.tags).toEqual([
          path.startsWith('/api/v1/support') ? 'Support' : 'Admin email templates',
        ]);
      }
    }
    const save = (
      document.paths['/api/v1/admin/email-templates/{key}'] as Record<
        string,
        { responses: Record<string, unknown> }
      >
    ).put;
    expect(Object.keys(save?.responses ?? {})).toEqual(
      expect.arrayContaining(['200', '400', '401', '403', '404']),
    );
    const logo = (
      document.paths['/api/v1/admin/email-branding/{audience}/logo'] as Record<
        string,
        { responses: Record<string, unknown>; requestBody?: { content: Record<string, unknown> } }
      >
    ).put;
    expect(Object.keys(logo?.requestBody?.content ?? {})).toEqual(['multipart/form-data']);
    expect(Object.keys(logo?.responses ?? {})).toEqual(
      expect.arrayContaining(['200', '400', '413', '503']),
    );
  });
});
