import {
  announcementJobId,
  announcementStartJobId,
  dataExportJobId,
  messageEmailJobId,
  REMINDER_KINDS,
  reminderJobId,
} from './notification-jobs';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const OTHER = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4f';

/** The queue's rule for custom ids: no ":" at all, or exactly three parts. */
const isAccepted = (jobId: string): boolean =>
  !jobId.includes(':') || jobId.split(':').length === 3;

describe('notification job ids', () => {
  it('are all ids the queue accepts', () => {
    const ids = [
      dataExportJobId(ID),
      announcementJobId({ announcementId: ID }),
      announcementJobId({ announcementId: ID, after: OTHER }),
      announcementStartJobId(ID, new Date('2026-12-18T09:00:00.000Z')),
      messageEmailJobId(ID, OTHER),
      ...REMINDER_KINDS.map((kind) => reminderJobId(kind, ID, OTHER)),
    ];
    for (const id of ids) expect({ id, accepted: isAccepted(id) }).toEqual({ id, accepted: true });
  });

  it('gives each data export its own id', () => {
    expect(dataExportJobId(ID)).toBe(`data-export-${ID}`);
    expect(dataExportJobId(ID)).not.toBe(dataExportJobId(OTHER));
  });
});
