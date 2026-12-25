import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { ResourceFanout } from '../../src/modules/notifications/resource-fanout.service';
import { ResourceSeedSync } from '../../src/modules/resources/resource-seed.sync';
import { RESOURCE_SEEDS } from '../../src/modules/resources/resource-seed';
import { NotificationsProducer } from '../../src/queues/producers/notifications.producer';
import { RealtimePublisher } from '../../src/websocket/realtime-publisher';
import { realDocx, realPdf, realPptx } from '../fixtures/resource-files';
import { adminWith, roleWith } from './support/admin-team-helpers';
import {
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  WEBAPP_ORIGIN,
  type TestApp,
} from './support/test-app';

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };

jest.setTimeout(120_000);

let t: TestApp;
let sessions: CandidateSessionService;

interface Person {
  id: string;
  token: string;
}

interface Started {
  id: string;
  uploadUrl: string;
  contentType: string;
  fileType: string;
}

interface Resource {
  id: string;
  title: string;
  description: string;
  fileType: string;
  kind: string;
  source: string;
  exam: { id: string; name: string } | null;
  category: { id: string; name: string } | null;
  isWholeCategory: boolean;
  uploader: { id: string; fullName: string; photoUrl: string | null } | null;
  downloadCount: number;
  status: string;
  isMine: boolean;
  isReported: boolean;
}

interface ResourcePage {
  items: Resource[];
  total: number;
  totalPages: number;
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;
const errorOf = (response: LightMyRequestResponse) =>
  response.json<{ error: { code: string; details?: { field: string }[] } }>().error;

function call(
  origin: string,
  method: Method,
  path: string,
  token?: string,
  body?: object,
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: {
      origin,
      'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { payload: body as Record<string, unknown> }),
  });
}
const candidateCall = (method: Method, path: string, person?: Person, body?: object) =>
  call(WEBAPP_ORIGIN, method, path, person?.token, body);
const adminCall = (method: Method, path: string, token?: string, body?: object) =>
  call(DASHBOARD_ORIGIN, method, path, token, body);

async function candidate(
  firstName: string,
  lastName: string,
  options: { verified?: boolean; exams?: string[] } = {},
): Promise<Person> {
  const user = await t.prisma.user.create({
    data: {
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
      firstName,
      lastName,
      emailVerifiedAt: options.verified === false ? null : new Date(),
    },
  });
  if (options.exams) {
    await t.prisma.candidateOnboarding.create({
      data: {
        userId: user.id,
        completedSteps: [],
        answeredSteps: [],
        answers: { exam: { exams: options.exams.map((examId) => ({ examId, month: null })) } },
      },
    });
  }
  const token = (await sessions.start(user, CONTEXT, { persistent: true })).view.accessToken;
  return { id: user.id, token };
}

/** Starts an upload of `file` as `fileName` and PUTs it, like the browser. */
async function upload(
  send: (path: string, body: object) => Promise<LightMyRequestResponse>,
  path: string,
  file: Buffer,
  fileName: string,
): Promise<Started> {
  const started = await send(path, { fileName, sizeBytes: file.length });
  expect(started.statusCode).toBe(201);
  const link = data<Started>(started);
  expect(t.storage.browserPut(link.uploadUrl, file, link.contentType)).toBe(200);
  return link;
}

const candidateUpload = (person: Person, file: Buffer, fileName: string) =>
  upload(
    (path, body) => candidateCall('POST', path, person, body),
    '/resources/uploads',
    file,
    fileName,
  );
const adminUpload = (token: string, file: Buffer, fileName: string) =>
  upload(
    (path, body) => adminCall('POST', path, token, body),
    '/admin/resources/uploads',
    file,
    fileName,
  );

async function addResource(
  person: Person,
  file: Buffer,
  fileName: string,
  details: object,
): Promise<Resource> {
  const started = await candidateUpload(person, file, fileName);
  const created = await candidateCall('POST', '/resources', person, {
    uploadId: started.id,
    ...details,
  });
  expect(created.statusCode).toBe(201);
  return data<Resource>(created);
}

const keyOf = (link: Started) => new URL(link.uploadUrl).pathname.slice(1);

beforeAll(async () => {
  t = await createTestApp();
  sessions = t.app.get(CandidateSessionService);
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
  jest.restoreAllMocks();
});

describe('Resource library for candidates', () => {
  it('uploads, finishes and shows a resource to everyone at once, and tells admins', async () => {
    const viewer = await adminWith(t, 'viewer@studipod.com', 'Grace', 'Hopper');
    const created = jest.spyOn(t.app.get(RealtimePublisher), 'adminNotificationCreated');
    const amara = await candidate('Amara', 'Nwosu');
    const tunde = await candidate('Tunde', 'Bello');

    const started = await candidateUpload(amara, realPdf(), 'Sepsis notes.pdf');
    expect(started).toMatchObject({ contentType: 'application/pdf', fileType: 'pdf' });
    expect(keyOf(started)).toMatch(new RegExp(`^resources/users/${amara.id}/.+\\.pdf$`));
    const done = await candidateCall('POST', '/resources', amara, {
      uploadId: started.id,
      title: '  Sepsis First Hour Notes ',
      description: 'My summary of the first hour.',
      examId: 'gb-plab-1',
    });
    expect(done.statusCode).toBe(201);
    const resource = data<Resource>(done);
    expect(resource).toMatchObject({
      title: 'Sepsis First Hour Notes',
      fileType: 'pdf',
      kind: 'pdf',
      source: 'community',
      exam: { id: 'gb-plab-1', name: 'PLAB 1' },
      isWholeCategory: false,
      uploader: { id: amara.id, fullName: 'Amara Nwosu' },
      downloadCount: 0,
      status: 'live',
      isMine: true,
    });
    expect(await t.prisma.resourceUpload.count()).toBe(0);

    const list = data<ResourcePage>(await candidateCall('GET', '/resources', tunde));
    expect(list.items.map((item) => item.id)).toEqual([resource.id]);
    expect(list.items[0]).toMatchObject({ isMine: false, isReported: false });
    const detail = await candidateCall('GET', `/resources/${resource.id}`, tunde);
    expect(data<Resource>(detail).uploader?.fullName).toBe('Amara Nwosu');

    const bell = await t.prisma.adminNotification.findMany({
      where: { administratorId: viewer.id },
    });
    expect(bell).toEqual([
      expect.objectContaining({
        type: 'resource.added',
        title: 'New resource from Amara Nwosu',
        body: 'Sepsis First Hour Notes, for PLAB 1.',
        link: `/resources/${resource.id}`,
      }),
    ]);
    expect(created).toHaveBeenCalledWith(viewer.id, bell[0]?.id, 1);
  });

  it('rejects a renamed file, deletes it, and refuses other types and sizes up front', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const spoofed = await candidateUpload(amara, realPdf(), 'Cardio summary.docx');
    expect(t.storage.privateObjects.has(keyOf(spoofed))).toBe(true);
    const rejected = await candidateCall('POST', '/resources', amara, {
      uploadId: spoofed.id,
      title: 'Cardio summary',
      examId: 'gb-plab-1',
    });
    expect(rejected.statusCode).toBe(415);
    expect(errorOf(rejected).code).toBe('resources.file_unsupported');
    expect(t.storage.privateObjects.has(keyOf(spoofed))).toBe(false);
    expect(await t.prisma.resourceUpload.count()).toBe(0);
    expect(await t.prisma.resource.count()).toBe(0);

    const image = await candidateCall('POST', '/resources/uploads', amara, {
      fileName: 'photo.png',
      sizeBytes: 100,
    });
    expect(image.statusCode).toBe(415);
    const wrongType = await candidateCall('POST', '/resources/uploads', amara, {
      fileName: 'notes.pdf',
      sizeBytes: 100,
      contentType: 'image/png',
    });
    expect(wrongType.statusCode).toBe(415);
    const huge = await candidateCall('POST', '/resources/uploads', amara, {
      fileName: 'notes.pdf',
      sizeBytes: 50 * 1024 * 1024 + 1,
    });
    expect(huge.statusCode).toBe(413);
    expect(errorOf(huge).code).toBe('resources.file_too_large');
  });

  it('needs a confirmed email, one exam or category, and a subject from the syllabus', async () => {
    const unverified = await candidate('Uche', 'Eze', { verified: false });
    const refused = await candidateCall('POST', '/resources/uploads', unverified, {
      fileName: 'notes.pdf',
      sizeBytes: 100,
    });
    expect(refused.statusCode).toBe(403);
    expect(errorOf(refused).code).toBe('resources.email_not_verified');

    const amara = await candidate('Amara', 'Nwosu');
    const started = await candidateUpload(amara, realPdf(), 'notes.pdf');
    const both = await candidateCall('POST', '/resources', amara, {
      uploadId: started.id,
      title: 'Notes',
      examId: 'gb-plab-1',
      categoryId: 'health',
    });
    expect(both.statusCode).toBe(400);
    expect(errorOf(both).details?.[0]?.field).toBe('examId');
    const topic = await candidateCall('POST', '/resources', amara, {
      uploadId: started.id,
      title: 'Notes',
      examId: 'gb-plab-1',
      topic: 'Not a subject',
    });
    expect(topic.statusCode).toBe(400);
    expect(errorOf(topic).details?.[0]?.field).toBe('topic');
    const whole = await candidateCall('POST', '/resources', amara, {
      uploadId: started.id,
      title: 'Notes for every health exam',
      categoryId: 'health',
    });
    expect(whole.statusCode).toBe(201);
    expect(data<Resource>(whole)).toMatchObject({
      exam: null,
      category: { id: 'health' },
      isWholeCategory: true,
    });
  });

  it('filters by exam, category, type, source, My exams and search, sorts and pages', async () => {
    const amara = await candidate('Amara', 'Nwosu', { exams: ['gb-plab-1'] });
    const plab = await addResource(amara, realPdf(), 'plab.pdf', {
      title: 'PLAB Cardiology Notes',
      examId: 'gb-plab-1',
    });
    const health = await addResource(amara, realDocx(), 'health.docx', {
      title: 'Health Study Planner',
      description: 'A planner for sepsis week.',
      categoryId: 'health',
    });
    const law = await addResource(amara, realPptx(), 'law.pptx', {
      title: 'Contract Law Slides',
      examId: 'gb-sqe1',
    });
    const ids = async (query: string) =>
      data<ResourcePage>(await candidateCall('GET', `/resources${query}`, amara)).items.map(
        (item) => item.id,
      );

    expect(await ids('?examId=gb-plab-1')).toEqual([health.id, plab.id]);
    expect(await ids('?categoryId=law')).toEqual([law.id]);
    expect(await ids('?type=word')).toEqual([health.id]);
    expect(await ids('?type=powerpoint')).toEqual([law.id]);
    expect(await ids('?source=studipod')).toEqual([]);
    expect(await ids('?source=community')).toHaveLength(3);
    expect(await ids('?myExams=true')).toEqual([health.id, plab.id]);
    expect(await ids('?search=SEPSIS')).toEqual([health.id]);
    expect(await ids('?pageSize=2&page=2')).toEqual([plab.id]);

    await candidateCall('POST', `/resources/${law.id}/download`, amara);
    expect((await ids('?sort=downloads'))[0]).toBe(law.id);

    const bad = await candidateCall('GET', '/resources?type=excel', amara);
    expect(bad.statusCode).toBe(400);
    const options = data<{ myExamIds: string[]; exams: { id: string }[]; categories: unknown[] }>(
      await candidateCall('GET', '/resources/options', amara),
    );
    expect(options.myExamIds).toEqual(['gb-plab-1']);
    expect(options.exams.some((exam) => exam.id === 'gb-plab-1')).toBe(true);
    expect(options.categories.length).toBeGreaterThan(0);
  });

  it('downloads through a signed attachment link and counts totals and unique people', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const tunde = await candidate('Tunde', 'Bello');
    const resource = await addResource(amara, realPdf(), 'n.pdf', {
      title: 'PLAB: Cardiology / Notes',
      examId: 'gb-plab-1',
    });
    const first = await candidateCall('POST', `/resources/${resource.id}/download`, tunde);
    expect(first.statusCode).toBe(200);
    const link = data<{ url: string; fileName: string; downloadCount: number; expiresAt: string }>(
      first,
    );
    expect(link.url).toMatch(/^https:\/\/private\.test\/resources\/users\/.+\.pdf\?.*download=1/);
    expect(link.fileName).toBe('PLAB Cardiology Notes.pdf');
    expect(link.downloadCount).toBe(1);
    expect(new Date(link.expiresAt).getTime() - Date.now()).toBeLessThanOrEqual(300_000);

    await candidateCall('POST', `/resources/${resource.id}/download`, tunde);
    const third = await candidateCall('POST', `/resources/${resource.id}/download`, amara);
    expect(data<{ downloadCount: number }>(third).downloadCount).toBe(3);
    expect(await t.prisma.resourceDownload.count({ where: { resourceId: resource.id } })).toBe(3);
    const downloaders = await t.prisma.resourceDownloader.findMany({
      where: { resourceId: resource.id },
      orderBy: { downloads: 'desc' },
    });
    expect(downloaders.map((row) => [row.userId, row.downloads])).toEqual([
      [tunde.id, 2],
      [amara.id, 1],
    ]);
    const detail = data<Resource>(await candidateCall('GET', `/resources/${resource.id}`, tunde));
    expect(detail.downloadCount).toBe(3);
  });

  it('lets only the uploader edit and delete, and deletes the file too', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const tunde = await candidate('Tunde', 'Bello');
    const resource = await addResource(amara, realPdf(), 'n.pdf', {
      title: 'Cardiology Notes',
      examId: 'gb-plab-1',
    });
    const stored = await t.prisma.resource.findUniqueOrThrow({ where: { id: resource.id } });

    const notMine = await candidateCall('PATCH', `/resources/${resource.id}`, tunde, {
      title: 'Mine now',
    });
    expect(notMine.statusCode).toBe(403);
    expect(errorOf(notMine).code).toBe('resources.not_owner');
    const cannotDelete = await candidateCall('DELETE', `/resources/${resource.id}`, tunde);
    expect(cannotDelete.statusCode).toBe(403);

    const edited = await candidateCall('PATCH', `/resources/${resource.id}`, amara, {
      title: 'Cardiology Notes Revised',
      description: 'Now with valve disease.',
    });
    expect(edited.statusCode).toBe(200);
    expect(data<Resource>(edited)).toMatchObject({
      title: 'Cardiology Notes Revised',
      description: 'Now with valve disease.',
    });
    const mine = data<ResourcePage>(await candidateCall('GET', '/resources/mine', amara));
    expect(mine.items.map((item) => item.id)).toEqual([resource.id]);
    expect(data<ResourcePage>(await candidateCall('GET', '/resources/mine', tunde)).total).toBe(0);

    const deleted = await candidateCall('DELETE', `/resources/${resource.id}`, amara);
    expect(deleted.statusCode).toBe(204);
    expect(t.storage.privateObjects.has(stored.fileKey)).toBe(false);
    const gone = await candidateCall('GET', `/resources/${resource.id}`, tunde);
    expect(gone.statusCode).toBe(404);
  });

  it('reports to moderation once per person, never your own, and tells admins', async () => {
    const viewer = await adminWith(t, 'viewer@studipod.com', 'Grace', 'Hopper');
    const amara = await candidate('Amara', 'Nwosu');
    const tunde = await candidate('Tunde', 'Bello');
    const resource = await addResource(amara, realPdf(), 'n.pdf', {
      title: 'Cardiology Notes',
      examId: 'gb-plab-1',
    });
    const own = await candidateCall('POST', `/resources/${resource.id}/report`, amara, {
      reason: 'spam',
    });
    expect(own.statusCode).toBe(403);
    const noDetails = await candidateCall('POST', `/resources/${resource.id}/report`, tunde, {
      reason: 'other',
    });
    expect(noDetails.statusCode).toBe(400);
    const reported = await candidateCall('POST', `/resources/${resource.id}/report`, tunde, {
      reason: 'spam',
    });
    expect(reported.statusCode).toBe(204);
    const again = await candidateCall('POST', `/resources/${resource.id}/report`, tunde, {
      reason: 'offensive',
    });
    expect(again.statusCode).toBe(409);
    expect(errorOf(again).code).toBe('resources.already_reported');
    expect(
      data<Resource>(await candidateCall('GET', `/resources/${resource.id}`, tunde)).isReported,
    ).toBe(true);

    const notices = await t.prisma.adminNotification.findMany({
      where: { administratorId: viewer.id, type: 'resource.reported' },
    });
    expect(notices).toHaveLength(1);
    expect(notices[0]?.title).toBe('Resource reported: Cardiology Notes');

    const reports = data<{
      items: { id: string; openReports: number }[];
      counts: { reported: number };
    }>(await adminCall('GET', '/admin/resources?status=reported', viewer.token));
    expect(reports.items).toEqual([expect.objectContaining({ id: resource.id, openReports: 1 })]);
    expect(reports.counts.reported).toBe(1);
    expect(
      data<{ openReports: number }>(
        await adminCall('GET', '/admin/resources/summary', viewer.token),
      ),
    ).toEqual({ openReports: 1 });
  });

  it('needs the candidate token', async () => {
    const response = await candidateCall('GET', '/resources');
    expect(response.statusCode).toBe(401);
  });
});

describe('Resource library for administrators', () => {
  it('lists, opens, pages downloaders, removes and restores with an audit trail', async () => {
    const admin = await adminWith(t, 'ada@studipod.com', 'Ada', 'Lovelace');
    const amara = await candidate('Amara', 'Nwosu');
    const tunde = await candidate('Tunde', 'Bello');
    const resource = await addResource(amara, realPdf(), 'n.pdf', {
      title: 'Cardiology Notes',
      examId: 'gb-plab-1',
    });
    await candidateCall('POST', `/resources/${resource.id}/download`, tunde);
    await candidateCall('POST', `/resources/${resource.id}/download`, tunde);
    await candidateCall('POST', `/resources/${resource.id}/download`, amara);

    const list = data<{
      items: { id: string; uniqueDownloaders: number; downloadCount: number }[];
    }>(await adminCall('GET', '/admin/resources?source=user&uploader=nwosu', admin.token));
    expect(list.items).toEqual([
      expect.objectContaining({ id: resource.id, downloadCount: 3, uniqueDownloaders: 2 }),
    ]);
    expect(
      data<{ items: unknown[] }>(
        await adminCall('GET', '/admin/resources?source=admin', admin.token),
      ).items,
    ).toEqual([]);

    const detail = data<{
      file: { originalFileName: string };
      uploaderCard: { email: string; resourceCount: number } | null;
      reports: unknown[];
    }>(await adminCall('GET', `/admin/resources/${resource.id}`, admin.token));
    expect(detail.file.originalFileName).toBe('n.pdf');
    expect(detail.uploaderCard).toMatchObject({
      email: 'amara.nwosu@example.com',
      resourceCount: 1,
    });

    const downloaders = data<{
      items: { user: { id: string; fullName: string }; downloads: number }[];
      total: number;
      totalDownloads: number;
    }>(
      await adminCall('GET', `/admin/resources/${resource.id}/downloaders?pageSize=1`, admin.token),
    );
    expect(downloaders.total).toBe(2);
    expect(downloaders.totalDownloads).toBe(3);
    expect(downloaders.items).toHaveLength(1);
    expect(downloaders.items[0]?.user.fullName).toBe('Amara Nwosu');

    const own = await adminCall('POST', `/admin/resources/${resource.id}/download`, admin.token);
    expect(data<{ downloadCount: number }>(own).downloadCount).toBe(3);

    const removed = await adminCall('POST', `/admin/resources/${resource.id}/remove`, admin.token, {
      reason: 'Shares questions from a live paper.',
    });
    expect(removed.statusCode).toBe(200);
    expect(data<{ status: string; removal: { reason: string } }>(removed)).toMatchObject({
      status: 'removed',
      removal: { reason: 'Shares questions from a live paper.' },
    });
    const twice = await adminCall('POST', `/admin/resources/${resource.id}/remove`, admin.token, {
      reason: 'Again please.',
    });
    expect(twice.statusCode).toBe(409);

    expect((await candidateCall('GET', `/resources/${resource.id}`, tunde)).statusCode).toBe(404);
    expect(data<ResourcePage>(await candidateCall('GET', '/resources', tunde)).total).toBe(0);
    const ownView = data<Resource>(await candidateCall('GET', `/resources/${resource.id}`, amara));
    expect(ownView.status).toBe('removed');
    const blocked = await candidateCall('POST', `/resources/${resource.id}/download`, amara);
    expect(blocked.statusCode).toBe(409);

    const restored = await adminCall(
      'POST',
      `/admin/resources/${resource.id}/restore`,
      admin.token,
      {
        reason: 'Checked again: fine.',
      },
    );
    expect(restored.statusCode).toBe(200);
    expect((await candidateCall('GET', `/resources/${resource.id}`, tunde)).statusCode).toBe(200);

    const edited = await adminCall('PATCH', `/admin/resources/${resource.id}`, admin.token, {
      title: 'Cardiology Notes for PLAB',
    });
    expect(data<{ title: string }>(edited).title).toBe('Cardiology Notes for PLAB');

    const actions = (
      await t.prisma.auditLog.findMany({
        where: { action: { startsWith: 'admin.resources.' } },
        orderBy: { createdAt: 'asc' },
      })
    ).map((row) => row.action);
    expect(actions).toEqual([
      'admin.resources.removed',
      'admin.resources.restored',
      'admin.resources.updated',
    ]);
  });

  it('adds a StudiPod team resource and tells only candidates with that exam', async () => {
    const admin = await adminWith(t, 'ada@studipod.com', 'Ada', 'Lovelace');
    const plab = await candidate('Amara', 'Nwosu', { exams: ['gb-plab-1'] });
    const sqe = await candidate('Tunde', 'Bello', { exams: ['gb-sqe1'] });
    const none = await candidate('Uche', 'Eze');
    const queued = jest.spyOn(t.app.get(NotificationsProducer), 'resourceFanout');

    const started = await adminUpload(admin.token, realPptx(), 'ECG slides.pptx');
    expect(keyOf(started)).toMatch(/^resources\/studipod\/.+\.pptx$/);
    const created = await adminCall('POST', '/admin/resources', admin.token, {
      uploadId: started.id,
      title: 'ECG Patterns Slides',
      examId: 'gb-plab-1',
    });
    expect(created.statusCode).toBe(201);
    const resource = data<{
      id: string;
      source: string;
      uploader: unknown;
      addedBy: { fullName: string };
    }>(created);
    expect(resource).toMatchObject({
      source: 'studipod',
      uploader: null,
      addedBy: { fullName: 'Ada Lovelace' },
    });
    expect(queued).toHaveBeenCalledWith({ resourceId: resource.id });

    await t.app.get(ResourceFanout).sendBatch(resource.id);
    const notified = await t.prisma.notification.findMany({ where: { type: 'resource.added' } });
    expect(notified.map((row) => row.userId)).toEqual([plab.id]);
    expect(notified.map((row) => row.userId)).not.toContain(sqe.id);
    expect(notified.map((row) => row.userId)).not.toContain(none.id);
    // A retried batch adds nothing.
    await t.app.get(ResourceFanout).sendBatch(resource.id);
    expect(await t.prisma.notification.count({ where: { type: 'resource.added' } })).toBe(1);

    const listed = data<ResourcePage>(
      await candidateCall('GET', '/resources?source=studipod', sqe),
    );
    expect(listed.items[0]).toMatchObject({ id: resource.id, uploader: null, source: 'studipod' });
    const feed = data<{ items: { title: string; href: string }[] }>(
      await candidateCall('GET', '/notifications', plab),
    );
    expect(feed.items[0]).toMatchObject({
      title: 'New resource for PLAB 1',
      href: `/resources/${resource.id}`,
    });
  });

  it('tells candidates with any exam of the category for a whole category resource', async () => {
    const admin = await adminWith(t, 'ada@studipod.com', 'Ada', 'Lovelace');
    const plab = await candidate('Amara', 'Nwosu', { exams: ['gb-plab-1'] });
    const sqe = await candidate('Tunde', 'Bello', { exams: ['gb-sqe1'] });
    const started = await adminUpload(admin.token, realDocx(), 'planner.docx');
    const created = await adminCall('POST', '/admin/resources', admin.token, {
      uploadId: started.id,
      title: 'Health Study Planner',
      categoryId: 'health',
    });
    const id = data<{ id: string }>(created).id;
    await t.app.get(ResourceFanout).sendBatch(id);
    const notified = await t.prisma.notification.findMany({ where: { type: 'resource.added' } });
    expect(notified.map((row) => row.userId)).toEqual([plab.id]);
    expect(notified.map((row) => row.userId)).not.toContain(sqe.id);
  });

  it('resolves reports and keeps catalogue items with resources from being deleted', async () => {
    const admin = await adminWith(t, 'ada@studipod.com', 'Ada', 'Lovelace');
    const amara = await candidate('Amara', 'Nwosu');
    const tunde = await candidate('Tunde', 'Bello');
    const resource = await addResource(amara, realPdf(), 'n.pdf', {
      title: 'Cardiology Notes',
      examId: 'gb-plab-1',
    });
    await candidateCall('POST', `/resources/${resource.id}/report`, tunde, { reason: 'spam' });
    const detail = data<{
      reports: { id: string; status: string; reporter: { fullName: string } }[];
    }>(await adminCall('GET', `/admin/resources/${resource.id}`, admin.token));
    expect(detail.reports[0]).toMatchObject({
      status: 'open',
      reporter: { fullName: 'Tunde Bello' },
    });
    const reportId = detail.reports[0]?.id ?? '';
    const resolved = await adminCall(
      'POST',
      `/admin/resources/${resource.id}/reports/${reportId}/resolve`,
      admin.token,
      { note: 'Genuine notes. No action.' },
    );
    expect(resolved.statusCode).toBe(200);
    expect(data<{ reports: { status: string }[] }>(resolved).reports[0]?.status).toBe('resolved');
    const again = await adminCall(
      'POST',
      `/admin/resources/${resource.id}/reports/${reportId}/resolve`,
      admin.token,
      { note: 'Again.' },
    );
    expect(again.statusCode).toBe(409);
    // A resolved report lets the person report it again.
    const reportAgain = await candidateCall('POST', `/resources/${resource.id}/report`, tunde, {
      reason: 'offensive',
    });
    expect(reportAgain.statusCode).toBe(204);

    const examDelete = await adminCall('DELETE', '/admin/catalogue/exams/gb-plab-1', admin.token);
    expect(examDelete.statusCode).toBe(409);
  });

  it('needs resources.view to read and resources.manage to change', async () => {
    await roleWith(t, 'resource-viewer', ['resources.view']);
    await roleWith(t, 'feed-only', ['feed.view']);
    const viewer = await adminWith(t, 'viewer@studipod.com', 'Grace', 'Hopper', [
      'resource-viewer',
    ]);
    const outsider = await adminWith(t, 'outsider@studipod.com', 'Alan', 'Turing', ['feed-only']);
    const amara = await candidate('Amara', 'Nwosu');
    const resource = await addResource(amara, realPdf(), 'n.pdf', {
      title: 'Cardiology Notes',
      examId: 'gb-plab-1',
    });

    expect((await adminCall('GET', '/admin/resources', outsider.token)).statusCode).toBe(403);
    expect(
      (await adminCall('GET', `/admin/resources/${resource.id}`, outsider.token)).statusCode,
    ).toBe(403);
    expect((await adminCall('GET', '/admin/resources', viewer.token)).statusCode).toBe(200);
    const remove = await adminCall('POST', `/admin/resources/${resource.id}/remove`, viewer.token, {
      reason: 'Not allowed to.',
    });
    expect(remove.statusCode).toBe(403);
    const start = await adminCall('POST', '/admin/resources/uploads', viewer.token, {
      fileName: 'notes.pdf',
      sizeBytes: 100,
    });
    expect(start.statusCode).toBe(403);
    expect((await adminCall('GET', '/admin/resources')).statusCode).toBe(401);
    // Only holders of resources.view hear about new resources.
    await addResource(amara, realPdf(), 'm.pdf', { title: 'More Notes', examId: 'gb-plab-1' });
    expect(
      await t.prisma.adminNotification.count({ where: { administratorId: outsider.id } }),
    ).toBe(0);
    expect(await t.prisma.adminNotification.count({ where: { administratorId: viewer.id } })).toBe(
      2,
    );
  });
});

describe('Seed resources', () => {
  it('adds the StudiPod team documents once, and skips without private storage', async () => {
    const sync = t.app.get(ResourceSeedSync);
    t.storage.privateConfigured = false;
    expect(await sync.sync()).toBe(0);
    t.storage.privateConfigured = true;
    expect(await sync.sync()).toBe(RESOURCE_SEEDS.length);
    expect(await sync.sync()).toBe(0);
    const rows = await t.prisma.resource.findMany({ where: { seedKey: { not: null } } });
    expect(rows).toHaveLength(RESOURCE_SEEDS.length);
    expect(rows.every((row) => row.uploaderId === null && !row.title.includes('—'))).toBe(true);
    for (const row of rows) expect(t.storage.privateObjects.has(row.fileKey)).toBe(true);
    const kinds = new Set(rows.map((row) => row.fileType));
    expect(kinds).toEqual(new Set(['PDF', 'DOCX', 'PPTX']));
  });
});
