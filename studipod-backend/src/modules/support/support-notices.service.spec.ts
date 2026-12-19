import type { ConfigType } from '@nestjs/config';
import type { appConfig } from '../../config/app.config';
import type { PrismaService } from '../../database/prisma.service';
import type { EmailContentService } from '../email/email-content.service';
import type { EmailService } from '../email/email.service';
import type { NotificationsService } from '../notifications/notifications.service';
import { SupportNotices } from './support-notices.service';

const TICKET = { id: 'ticket-1', number: 1042, subject: 'Can’t join group call', userId: 'user-1' };

function setup(person: { email: string; firstName: string; status: string } | null) {
  const prisma = { user: { findUnique: jest.fn().mockResolvedValue(person) } };
  const notifications = { create: jest.fn().mockResolvedValue(null) };
  const content = { compose: jest.fn().mockResolvedValue({ to: 'x', subject: 's' }) };
  const mailer = { sendInBackground: jest.fn() };
  const notices = new SupportNotices(
    { webappUrl: 'https://app.studipod.com/' } as ConfigType<typeof appConfig>,
    prisma as unknown as PrismaService,
    notifications as unknown as NotificationsService,
    content as unknown as EmailContentService,
    mailer as unknown as EmailService,
  );
  return { notices, notifications, content, mailer };
}

describe('SupportNotices', () => {
  it('tells the candidate in-app and by email, with the reply and a link to the ticket', async () => {
    const { notices, notifications, content, mailer } = setup({
      email: 'liam@example.com',
      firstName: 'Liam',
      status: 'ACTIVE',
    });
    await notices.replied(TICKET, 'Please allow camera access.');
    expect(notifications.create).toHaveBeenCalledWith('user-1', 'support.reply', {
      ticketId: 'ticket-1',
    });
    expect(content.compose).toHaveBeenCalledWith('candidate.support-reply', 'liam@example.com', {
      firstName: 'Liam',
      ticketNumber: '1042',
      ticketSubject: 'Can’t join group call',
      message: 'Please allow camera access.',
      link: 'https://app.studipod.com/help/contact/tickets/ticket-1',
    });
    expect(mailer.sendInBackground).toHaveBeenCalledTimes(1);
  });

  it('says nothing to closed accounts and never throws', async () => {
    const closed = setup({ email: 'a@example.com', firstName: 'A', status: 'DEACTIVATED' });
    await closed.notices.replied(TICKET, 'Hi');
    expect(closed.notifications.create).not.toHaveBeenCalled();
    expect(closed.mailer.sendInBackground).not.toHaveBeenCalled();

    const failing = setup({ email: 'a@example.com', firstName: 'A', status: 'ACTIVE' });
    failing.content.compose.mockRejectedValue(new Error('template broken'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(failing.notices.replied(TICKET, 'Hi')).resolves.toBeUndefined();
    expect(failing.mailer.sendInBackground).not.toHaveBeenCalled();
  });
});
