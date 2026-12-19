import type { LightMyRequestResponse } from 'fastify';
import { DASHBOARD_ORIGIN, seedAdministrator, type TestApp } from './test-app';

// Shared by the Admin users, Roles & permissions and Audit log specs.

export const API = '/api/v1';
export const PASSWORD = 'violet-harbour-lantern-92';

export type Method = 'GET' | 'POST' | 'PATCH';

export function caller(t: TestApp) {
  return (
    method: Method,
    path: string,
    token?: string,
    body?: object,
  ): Promise<LightMyRequestResponse> =>
    t.app.inject({
      method,
      url: `${API}${path}`,
      headers: {
        origin: DASHBOARD_ORIGIN,
        'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { payload: body as Record<string, unknown> }),
    });
}

export const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;

export const errorOf = (response: LightMyRequestResponse) =>
  response.json<{
    error: { code: string; details?: { field: string }[]; meta?: Record<string, unknown> };
  }>().error;

/** Password, then the emailed sign-in code. Returns the access token. */
export async function signIn(t: TestApp, email: string, password = PASSWORD): Promise<string> {
  const call = caller(t);
  const challenge = await call('POST', '/admin/auth/sign-in', undefined, { email, password });
  if (challenge.statusCode !== 200) {
    throw new Error(`sign-in for ${email} answered ${challenge.statusCode}: ${challenge.body}`);
  }
  const verified = await call('POST', '/admin/auth/sign-in/verify', undefined, {
    challengeId: data<{ challengeId: string }>(challenge).challengeId,
    code: t.email.lastCodeFor(email),
  });
  return data<{ accessToken: string }>(verified).accessToken;
}

/** A custom role with exactly these permissions (made or reset). Returns its id. */
export async function roleWith(
  t: TestApp,
  key: string,
  permissions: readonly string[],
  name = key,
): Promise<string> {
  const role = await t.prisma.role.upsert({
    where: { key },
    create: { key, name, description: 'Test' },
    update: { name },
  });
  await t.prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
  const found = await t.prisma.permission.findMany({ where: { key: { in: [...permissions] } } });
  await t.prisma.rolePermission.createMany({
    data: found.map((p) => ({ roleId: role.id, permissionId: p.id })),
  });
  return role.id;
}

/** Seeds an administrator with these roles and signs them in. */
export async function adminWith(
  t: TestApp,
  email: string,
  firstName: string,
  lastName: string,
  roles: readonly string[] = ['super-admin'],
): Promise<{ id: string; token: string }> {
  const id = await seedAdministrator(t, { email, password: PASSWORD, firstName, lastName, roles });
  return { id, token: await signIn(t, email) };
}

/** The newest confirmation code emailed to an administrator. */
export function actionCode(t: TestApp, email: string): string {
  const code = t.email
    .to(email)
    .map((message) => /to confirm .+ is (\d{6})\./.exec(message.text)?.[1])
    .filter((value): value is string => value !== undefined)
    .at(-1);
  if (!code) throw new Error(`No confirmation code was emailed to ${email}`);
  return code;
}

/** Confirms a started team change with the code emailed to `email`. */
export async function confirmTeam(
  t: TestApp,
  token: string,
  email: string,
  started: LightMyRequestResponse,
): Promise<LightMyRequestResponse> {
  if (started.statusCode !== 200) {
    throw new Error(`expected a challenge, got ${started.statusCode}: ${started.body}`);
  }
  const { challengeId } = data<{ challengeId: string }>(started);
  return caller(t)('POST', `/admin/team/challenges/${challengeId}/confirm`, token, {
    code: actionCode(t, email),
  });
}

/** Custom roles left by an earlier test (roles aren't emptied between tests). */
export async function removeCustomRoles(t: TestApp): Promise<void> {
  await t.prisma.role.deleteMany({ where: { isSystem: false } });
}
