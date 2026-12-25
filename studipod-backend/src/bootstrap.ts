import { Readable } from 'node:stream';
import fastifyCookie from '@fastify/cookie';
import fastifyHelmet from '@fastify/helmet';
import fastifyMultipart from '@fastify/multipart';
import { VersioningType } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { resolveRequestId } from './common/utils/request-context';
import { appConfig } from './config/app.config';
import { jwtConfig } from './config/jwt.config';
import { IMPORT_LIMITS } from './modules/admin/catalogue/imports/catalogue-import-rules';
import { STRIPE_WEBHOOK_PATH } from './modules/subscriptions/billing.constants';

/** Every route's JSON body limit, except the few in LARGE_BODY_ROUTES. */
export const BODY_LIMIT_BYTES = 1024 * 1024;
/**
 * Routes that take a larger JSON body, by method and path after the API prefix. Only
 * these get more than BODY_LIMIT_BYTES.
 */
export const LARGE_BODY_ROUTES: readonly { method: string; path: string; bodyLimit: number }[] = [
  // Admin › Examinations › Import & export: up to 50,000 CSV rows.
  { method: 'POST', path: 'v1/admin/catalogue/imports', bodyLimit: IMPORT_LIMITS.bodyBytes },
];

/** The body limit a route gets from LARGE_BODY_ROUTES, or undefined for the global one. */
export function routeBodyLimit(
  method: string | readonly string[],
  url: string,
  apiPrefix: string,
): number | undefined {
  const methods = typeof method === 'string' ? [method] : method;
  const path = url.replace(/\/+$/, '');
  return LARGE_BODY_ROUTES.find(
    (route) => methods.includes(route.method) && path === `/${apiPrefix}/${route.path}`,
  )?.bodyLimit;
}
/** Routes whose exact request bytes are kept as `request.rawBody` (signed webhooks). */
export const RAW_BODY_ROUTES: readonly { method: string; path: string }[] = [
  { method: 'POST', path: `v1/${STRIPE_WEBHOOK_PATH}` },
];

export function keepsRawBody(
  method: string | readonly string[],
  url: string,
  apiPrefix: string,
): boolean {
  const methods = typeof method === 'string' ? [method] : method;
  const path = url.replace(/\/+$/, '');
  return RAW_BODY_ROUTES.some(
    (route) => methods.includes(route.method) && path === `/${apiPrefix}/${route.path}`,
  );
}

/**
 * Reads the body before Fastify parses it, keeps the bytes on the request (Stripe checks its
 * signature against them) and hands Fastify the same bytes to parse as usual.
 */
async function captureRawBody(
  request: { rawBody?: Buffer },
  _reply: unknown,
  payload: NodeJS.ReadableStream,
): Promise<NodeJS.ReadableStream> {
  const chunks: Buffer[] = [];
  for await (const chunk of payload) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const body = Buffer.concat(chunks);
  request.rawBody = body;
  return Readable.from([body]);
}
const CORS_MAX_AGE_SECONDS = 600;
/** The largest file any route takes (a Feed video); routes set tighter limits. */
const MULTIPART_MAX_FILE_BYTES = 100 * 1024 * 1024;

/**
 * Fastify adapter: trusts exactly N proxy hops (Cloudflare + Traefik = 2) so a
 * client-supplied X-Forwarded-For cannot spoof request.ip, and reuses a valid
 * client X-Request-Id for log correlation.
 */
export function createFastifyAdapter(trustedProxyHops: number): FastifyAdapter {
  return new FastifyAdapter({
    trustProxy: (_address, hop) => hop < trustedProxyHops,
    bodyLimit: BODY_LIMIT_BYTES,
    genReqId: (request: { headers: Record<string, string | string[] | undefined> }) =>
      resolveRequestId(request.headers['x-request-id']),
  });
}

/**
 * Security middleware, CORS, cookies and routing, in the order defined in
 * docs/api/api-architecture.md#bootstrap-order. Validation, the error
 * envelope, the response envelope and rate limiting are global providers in AppModule.
 */
export async function configureApp(app: NestFastifyApplication): Promise<void> {
  const settings = app.get<ConfigType<typeof appConfig>>(appConfig.KEY);
  const jwt = app.get<ConfigType<typeof jwtConfig>>(jwtConfig.KEY);

  const fastify = app.getHttpAdapter().getInstance();
  // Runs as Nest registers each route on init, so it must be added before then.
  fastify.addHook('onRoute', (route) => {
    const bodyLimit = routeBodyLimit(route.method, route.url, settings.apiPrefix);
    if (bodyLimit !== undefined) route.bodyLimit = bodyLimit;
    if (keepsRawBody(route.method, route.url, settings.apiPrefix)) {
      const existing = route.preParsing;
      route.preParsing = [
        ...(Array.isArray(existing) ? existing : existing ? [existing] : []),
        captureRawBody as never,
      ];
    }
  });
  fastify.addHook('onSend', async (request, reply) => {
    void reply.header('X-Request-Id', request.id);
  });

  await app.register(fastifyHelmet, {
    // JSON API: no inline content to allow. Swagger UI is only enabled outside production.
    contentSecurityPolicy: settings.swaggerEnabled ? false : undefined,
  });
  app.enableCors({
    origin: [...settings.cors.allowedOrigins],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'Idempotency-Key'],
    // Content-Disposition names downloads; the audit log export says how many rows matched.
    exposedHeaders: ['X-Request-Id', 'Content-Disposition', 'X-Total-Rows', 'X-Truncated'],
    maxAge: CORS_MAX_AGE_SECONDS,
  });
  await app.register(fastifyCookie, { secret: jwt.cookieSecret });
  // multipart/form-data for file uploads. Routes read files with request.file()
  // and set their own, tighter limits; these are the ceiling for any route.
  await app.register(fastifyMultipart, {
    limits: { fileSize: MULTIPART_MAX_FILE_BYTES, files: 1, fields: 10, parts: 11 },
  });

  app.setGlobalPrefix(settings.apiPrefix);
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: settings.apiVersion });

  if (settings.swaggerEnabled) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Studipod API')
        .setDescription(
          [
            'Successful responses are `{ "data": … }`; errors are `{ "error": { code, message, details?, meta?, requestId } }`.',
            'Clients branch on `error.code`. Send an `X-Request-Id` header to correlate requests with server logs.',
            'Admin routes need `Authorization: Bearer <accessToken>` from the sign-in or refresh response.',
            'Refresh and sign-out use the HttpOnly `studipod_admin_refresh` cookie, which the browser sends from the admin dashboard; they cannot be tried from this page.',
          ].join('\n\n'),
        )
        .setVersion(settings.apiVersion)
        .addTag('Health', 'Liveness and readiness checks for load balancers and orchestrators.')
        .addTag(
          'Admin authentication',
          'Admin dashboard sign-in: password and emailed code, sessions, refresh, sign-out, password reset and access requests.',
        )
        .addTag(
          'Admin account',
          "The signed-in administrator's own account (My profile and Security): profile, active sessions, sign-in activity and change password. Every route needs the access token.",
        )
        .addTag(
          'Admin dashboard',
          'Sidebar › Dashboard › Overview: counts and short lists from real records (candidates, support tickets, administrator activity), filtered by the role’s permissions. Needs dashboard.view.',
        )
        .addTag(
          'Admin catalogue',
          'Sidebar › Examinations: the exam catalogue, professions and education levels, the onboarding taxonomy (countries, regions and time zones, languages, profession groups) and candidates’ “Request it” requests. Reading needs exams.view; changes need exams.manage and are audited.',
        )
        .addTag(
          'Candidate authentication',
          'Webapp (PWA) accounts: sign up, log in, the session refresh used by the splash screen, log out, email verification and password reset. Blocked accounts can’t log in; logging in to a closed account within 30 days reopens it. Separate from the admin routes under /admin.',
        )
        .addBearerAuth(
          {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description: 'Admin access token',
          },
          'accessToken',
        )
        .addCookieAuth(
          'studipod_admin_refresh',
          { type: 'apiKey', in: 'cookie', description: 'Admin refresh token (HttpOnly)' },
          'refreshCookie',
        )
        .addTag(
          'Candidate onboarding',
          'Webapp onboarding (design 11): progress, each step saved on Continue, skip, start again, finish with suggested partners, and the profile photo. Needs the candidate access token.',
        )
        .addTag(
          'Exam directory',
          'Webapp Exam directory (design 13B): every listed exam with its details and how many candidates prepare for it, and the filters. Needs the candidate access token.',
        )
        .addTag(
          'My exams',
          'Webapp My examinations (design 13): the exams a candidate prepares for, kept in their onboarding exam answer. Add from the directory, remove, and save subjects and weak areas. Needs the candidate access token.',
        )
        .addTag(
          'Support',
          'Webapp Help › Contact support: send a ticket (with an optional screenshot), list your own tickets, read the conversation with support, reply (with an optional screenshot; a resolved or closed ticket reopens within 7 days) and close a ticket. Internal notes of the team never appear. Needs the candidate access token.',
        )
        .addTag(
          'Account deactivation',
          'Webapp Settings › Delete account: ask StudiPod to deactivate the account, see the answer, or cancel while it waits. An administrator answers within 30 days; once approved the account closes and its data is erased 30 days later unless they log in again. Needs the candidate access token.',
        )
        .addTag(
          'Account settings',
          'Webapp Settings › Personal information, Password & security and Connected accounts: names and an optional mobile number, changing the email (a single-use link to the new address, a notice to the old one), changing the password, the devices that are logged in (log out one or every other), and connecting or disconnecting Google and Apple. Needs the candidate access token, except opening the emailed link. Changes are audited without personal details.',
        )
        .addTag(
          'Download your data',
          'Webapp Settings › Download your data: ask for a copy once a day; the worker builds a JSON file of the candidate’s own data, keeps it privately for 7 days and emails a signed link. Needs the candidate access token.',
        )
        .addTag(
          'Admin users',
          'Sidebar › Users › All users: candidate accounts (contact details masked), profiles and the Account deactivation queue. Reading needs users.view. Reactivate, block, unblock, show contact details, sign out of every device and approving a deactivation need users.manage, a reason and a code emailed to the administrator; everything is audited.',
        )
        .addTag(
          'Admin email templates',
          "Sidebar › Settings › Email templates: the wording of every email StudiPod sends (candidate emails from the webapp and staff emails from the admin dashboard), with previews and test emails, and each audience's branding: colours, logo, banner, the Need help card with the support email and Contact Center number, social links and footer text. Reading needs emails.view; changes need emails.manage; changes are audited.",
        )
        .addTag(
          'Admin matching',
          'Sidebar › Matching: Configuration (match score weights, rating thresholds, the lowest score shown, Discover settings and request rules) with the Match checker, Activity (requests, connections, the funnel and supply per exam) and the Matching tab of a user’s profile. Request notes are never returned. Reading needs matching.view; changes need matching.manage and are audited.',
        )
        .addTag(
          'Home',
          'Webapp Home: this week’s booked sessions and minutes practised (Monday to Monday in the candidate’s time zone) and profile completion with what is missing. The rest of Home comes from Sessions, Find partners, Groups, Messages and My exams. Needs the candidate access token.',
        )
        .addTag(
          'Find partners',
          'Webapp Find partners: Discover candidates on the same exam, the profile with its compatibility breakdown, connection requests (weekly allowance, expiry), My partners, and blocking and reporting. Needs the candidate access token.',
        )
        .addTag(
          'Sessions',
          'Webapp Sessions: Upcoming, Requests and History, New session and Practise now, accepting and declining, suggesting another time, withdrawing, cancelling (late cancellations count against reliability), marking a no-show and disputing one, and times partners are all free. Rules come from Bookings › Booking settings. Needs the candidate access token.',
        )
        .addTag(
          'Admin bookings',
          'Sidebar › Bookings: Sessions (summary, list and detail, cancelling for everyone, reversing a no-show, clearing a late cancellation), Problems (no-show disputes, reliability and booking restrictions), Booking settings, and the Sessions tab of a user’s profile. Candidates’ cancellation messages are never returned; dispute messages are, as they are written to StudiPod. Reading needs bookings.view; changes need bookings.manage and are audited.',
        )
        .addTag(
          'Messages',
          'Webapp Messages: one-to-one conversations between partners (former partners stay readable) and study group chats, delivery ticks, read, mute, archive, delete for me, and reporting from chat. Only connected partners can write one-to-one; any member writes in an active group. A block either way or a messaging restriction stops sending. Groups have no typing indicator and show "sent" only. Needs the candidate access token.',
        )
        .addTag(
          'Groups',
          'Webapp Groups: study groups for an exam. My groups, Discover (open groups for My exams), creating (Plus plan and a confirmed email, admin of up to 10), editing, deleting, joining and leaving, invitations to partners, roles (admin `owner`, moderator, member), removing members and handing a group on. Each group has one chat in Messages. Needs the candidate access token.',
        )
        .addTag(
          'Admin support',
          'Sidebar › Support: tickets candidates send from Help › Contact support, the conversation, internal notes, assignment, status, priority and category, and the support agents. Reading needs tickets.view; replies, notes and changes need tickets.reply; assigning needs tickets.assign. Every change is audited. Replies reach the candidate in-app and by email; notes never do.',
        )
        .addTag(
          'Admin groups',
          'Sidebar › Groups: every study group with its group admin, members, reports and history (message contents are never returned). Reading needs groups.view. Suspend, restore, delete, removing a member and changing the group admin need groups.manage and a reason, and are audited. Members are told when a group is suspended or restored.',
        )
        .addTag(
          'Moderation',
          'Webapp account standing: decisions Moderation made about the candidate (never the administrator’s note or name), a messaging restriction, appeals within 14 days, and updates on reports they sent. Two public routes let suspended or blocked people appeal with the one-time link from their email.',
        )
        .addTag(
          'Admin moderation',
          'Sidebar › Moderation: the Queue (severity and due times), the Case page (reports without who sent them, evidence, escalation, decision and history), reading reported private messages (moderation.messages, a reason and an emailed code, 30 minutes, other Super Admins emailed), Blocks, History and appeals (answered by a different administrator), and the Moderation tab of a user’s profile. Reading needs moderation.view; changes need moderation.manage; restrict, suspend and block need an emailed code. Everything is audited.',
        )
        .addTag(
          'Admin feed',
          'Sidebar › Feed: posts, reels, comments and photos candidates share (tabs, search, filters and stats), each item with its reports (never who sent them), decision and history, pauses on posting, and Activity. Posts and reels go live as soon as they are shared; moderation only reacts to reports. Reading needs feed.view; hiding, removing, restoring, comments, photos and decisions need feed.act; pausing needs feed.posting_access. Removing a post, reel or comment, every decision, pausing and changing a pause end need an emailed code. Authors and reporters are told in the app, and by email for removals and pauses. Everything is recorded in Activity and audited.',
        )
        .addTag(
          'Notifications',
          'Webapp notifications: the bell and the Notifications page (newest first, a cursor, the unread count), marking read, deleting one or clearing all, Settings › Notifications (email and push for messages, sessions, partner requests, reminders and news from StudiPod; account notices are always on; quiet hours) and this browser’s push subscription. Live updates arrive over Socket.IO on the /notifications namespace. Needs the candidate access token.',
        )
        .addTag(
          'Admin notifications',
          'Sidebar › Settings › Notifications: push and in-app wording with fields and length limits, turning a message off or on (safety notices are always on), test emails, the Delivery log (30 days, sending again after a failure), the Reminder rules and Announcements to every candidate. Reading needs notifications.view; changes need notifications.manage and are audited with a reason; announcements need notifications.announce and an emailed code.',
        )
        .addTag(
          'Admin administrators',
          'Admin & Security › Admin users: administrator accounts, invitations (72-hour links to /accept-invite), role changes, suspension, reactivation and removal. Reading needs admins.view; changes need admins.manage and an emailed code. Nobody changes their own access, only a Super Admin gives or changes Super Admin, nobody gives permissions they lack, and there is always an active Super Admin. Every change is audited.',
        )
        .addTag(
          'Admin roles',
          'Admin & Security › Roles & permissions: roles with their members and permissions, the permission catalogue grouped by module, creating, editing (with an emailed code) and deleting custom roles. Built-in roles are read-only. Changes apply from the members’ next request and are audited.',
        )
        .addTag(
          'Admin audit log',
          'Admin & Security › Audit log: every sign-in, security event and console change, newest first, with filters, a plain-words summary, a link to what it was about, the stored details (secrets hidden) and a CSV export. Needs audit.view.',
        )
        .addTag(
          'Catalogue',
          'Reference lists for onboarding (countries, regions with time zones, professions, education levels, exams, languages) and requests for missing professions and exams.',
        )
        .addBearerAuth(
          {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description: 'Candidate access token (webapp)',
          },
          'candidateAccessToken',
        )
        .addCookieAuth(
          'studipod_refresh',
          { type: 'apiKey', in: 'cookie', description: 'Candidate refresh token (HttpOnly)' },
          'candidateRefreshCookie',
        )
        .build(),
    );
    SwaggerModule.setup(`${settings.apiPrefix}/docs`, app, document);
  }
  app.enableShutdownHooks();
}
