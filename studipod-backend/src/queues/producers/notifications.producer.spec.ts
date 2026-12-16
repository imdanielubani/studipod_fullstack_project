import { NotificationsProducer } from './notifications.producer';

function setup() {
  const queue = {
    add: jest.fn(() => Promise.resolve({})),
    remove: jest.fn(() => Promise.resolve(1)),
    close: jest.fn(() => Promise.resolve()),
  };
  return { queue, producer: new NotificationsProducer(queue) };
}

describe('NotificationsProducer: scheduled announcements', () => {
  const now = new Date('2026-12-16T10:00:00.000Z');
  const at = new Date('2026-12-16T12:00:00.000Z');

  it('plans the start as a delayed job, one per announcement and time', async () => {
    const { producer, queue } = setup();
    await expect(producer.announcementStart({ announcementId: 'a1' }, at, now)).resolves.toBe(true);
    expect(queue.add).toHaveBeenCalledWith(
      'announcement-start',
      { announcementId: 'a1' },
      expect.objectContaining({
        delay: 2 * 3_600_000,
        jobId: `announcement-start:a1:${at.getTime()}`,
        removeOnComplete: true,
      }),
    );
  });

  it('starts at once when the time has passed', async () => {
    const { producer, queue } = setup();
    await producer.announcementStart({ announcementId: 'a1' }, now, at);
    expect(queue.add).toHaveBeenCalledWith(
      'announcement-start',
      expect.anything(),
      expect.objectContaining({ delay: 0 }),
    );
  });

  it('takes back a cancelled start, and never throws when the queue is down', async () => {
    const { producer, queue } = setup();
    await producer.cancelAnnouncementStart('a1', at);
    expect(queue.remove).toHaveBeenCalledWith(`announcement-start:a1:${at.getTime()}`);
    queue.remove.mockRejectedValueOnce(new Error('down'));
    await expect(producer.cancelAnnouncementStart('a1', at)).resolves.toBeUndefined();
  });
});
