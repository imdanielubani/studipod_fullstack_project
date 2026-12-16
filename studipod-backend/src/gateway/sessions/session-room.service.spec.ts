import type { PrismaService } from '../../database/prisma.service';
import type { BookingSettingsService } from '../../modules/bookings/booking-settings.service';
import { DEFAULT_BOOKING_SETTINGS } from '../../modules/bookings/bookings.constants';
import type { NotificationsProducer } from '../../queues/producers/notifications.producer';
import { SessionRoomService } from './session-room.service';

const STARTS = new Date('2026-12-16T18:00:00.000Z');
const ENDS = new Date('2026-12-16T19:00:00.000Z');
const at = (minutes: number) => new Date(STARTS.getTime() + minutes * 60_000);

function setup(
  options: {
    session?: Record<string, unknown> | null;
    seat?: Record<string, unknown> | null;
    claimed?: number;
  } = {},
) {
  const seat =
    options.seat === null
      ? []
      : [{ response: 'ACCEPTED', leftAt: null, roomJoinedAt: null, ...options.seat }];
  const prisma = {
    studySession: {
      findUnique: jest.fn(() =>
        Promise.resolve(
          options.session === null
            ? null
            : {
                status: 'CONFIRMED',
                startsAt: STARTS,
                endsAt: ENDS,
                participants: seat,
                ...options.session,
              },
        ),
      ),
    },
    studySessionParticipant: {
      updateMany: jest.fn(() => Promise.resolve({ count: options.claimed ?? 1 })),
      findUnique: jest.fn(() => Promise.resolve({ roomJoinedAt: at(-1) })),
    },
  };
  const settings = { current: jest.fn(() => Promise.resolve(DEFAULT_BOOKING_SETTINGS)) };
  const producer = { partnerWaiting: jest.fn(() => Promise.resolve(true)) };
  const room = new SessionRoomService(
    prisma as unknown as PrismaService,
    settings as unknown as BookingSettingsService,
    producer as unknown as NotificationsProducer,
  );
  return { room, prisma, producer };
}

describe('SessionRoomService.join', () => {
  it('records the first join and plans the check 2 minutes after the start', async () => {
    const { room, prisma, producer } = setup();
    const now = at(-5);
    await expect(room.join('me', 's1', now)).resolves.toEqual({
      joinedAt: now.toISOString(),
      isFirstJoin: true,
    });
    expect(prisma.studySessionParticipant.updateMany).toHaveBeenCalledWith({
      where: { sessionId: 's1', userId: 'me', roomJoinedAt: null },
      data: { roomJoinedAt: now },
    });
    expect(producer.partnerWaiting).toHaveBeenCalledWith(
      { sessionId: 's1', userId: 'me' },
      at(2),
      now,
    );
  });

  it('checks 2 minutes after a late join', async () => {
    const { room, producer } = setup();
    await room.join('me', 's1', at(10));
    expect(producer.partnerWaiting).toHaveBeenCalledWith(expect.anything(), at(12), at(10));
  });

  it('counts only the first join', async () => {
    const before = setup({ seat: { roomJoinedAt: at(-3) } });
    await expect(before.room.join('me', 's1', at(1))).resolves.toEqual({
      joinedAt: at(-3).toISOString(),
      isFirstJoin: false,
    });
    expect(before.producer.partnerWaiting).not.toHaveBeenCalled();
    const race = setup({ claimed: 0 });
    await expect(race.room.join('me', 's1', at(1))).resolves.toEqual({
      joinedAt: at(-1).toISOString(),
      isFirstJoin: false,
    });
    expect(race.producer.partnerWaiting).not.toHaveBeenCalled();
  });

  it('refuses before Join opens, after the end, and for sessions that are not booked', async () => {
    const opensAt = at(-DEFAULT_BOOKING_SETTINGS.joinOpensMinutes);
    await expect(setup().room.join('me', 's1', at(-30))).rejects.toMatchObject({
      code: 'sessions.room_closed',
      meta: { opensAt: opensAt.toISOString() },
    });
    await expect(setup().room.join('me', 's1', opensAt)).resolves.toMatchObject({
      isFirstJoin: true,
    });
    await expect(setup().room.join('me', 's1', ENDS)).rejects.toThrow();
    await expect(
      setup({ session: { status: 'CANCELLED' } }).room.join('me', 's1', at(0)),
    ).rejects.toThrow();
  });

  it('is only for people booked in', async () => {
    await expect(setup({ session: null }).room.join('me', 's1', at(0))).rejects.toThrow();
    await expect(setup({ seat: null }).room.join('me', 's1', at(0))).rejects.toThrow();
    await expect(
      setup({ seat: { response: 'PENDING' } }).room.join('me', 's1', at(0)),
    ).rejects.toThrow();
    await expect(
      setup({ seat: { leftAt: at(-60) } }).room.join('me', 's1', at(0)),
    ).rejects.toThrow();
  });
});
