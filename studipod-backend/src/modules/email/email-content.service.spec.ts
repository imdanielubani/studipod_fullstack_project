import type { ConfigType } from '@nestjs/config';
import type { appConfig } from '../../config/app.config';
import type { emailConfig } from '../../config/email.config';
import type { PrismaService } from '../../database/prisma.service';
import type { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { EmailContentService } from './email-content.service';

const email = {
  brand: {
    productName: 'StudiPod',
    assetsUrl: 'https://admin.studipod.com',
    logoUrl: 'https://admin.studipod.com/logos/studipod-logo.png',
    logoOnDarkUrl: 'https://admin.studipod.com/logos/studipod-logo-reverse.png',
    supportEmail: 'support@studipod.com',
  },
} as unknown as ConfigType<typeof emailConfig>;
const app = { webappUrl: 'https://app.studipod.com' } as ConfigType<typeof appConfig>;
const storage = {
  publicUrlOrNull: (key: string | null) => (key ? `https://cdn.studipod.com/${key}` : null),
} as unknown as ObjectStorage;

function service(prisma: unknown): EmailContentService {
  return new EmailContentService(email, app, prisma as PrismaService, storage);
}

const row = {
  audience: 'STAFF',
  pageColor: '#000000',
  headerColor: '#ffffff',
  bannerColor: '#ffffff',
  accentColor: '#ff0000',
  footerColor: '#000000',
  showBanner: false,
  logoKey: 'email/staff/logo-1.png',
  logoWidth: 400,
  logoHeight: 100,
  bannerKey: null,
  contactHeading: 'Questions?',
  supportEmail: 'help@studipod.com',
  phoneLabel: 'Call us',
  phone: '0800 000 000',
  buttonLabel: '',
  buttonUrl: '',
  socials: [
    { platform: 'x', url: 'https://x.com/studipod' },
    { platform: 'x', url: 'https://x.com/duplicate' },
    { platform: 'myspace', url: 'https://myspace.com' },
  ],
  footerText: 'Lagos',
  updatedById: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('EmailContentService', () => {
  it('sends with the defaults when the settings can’t be read', async () => {
    const prisma = {
      emailBranding: { findUnique: jest.fn().mockRejectedValue(new Error('db down')) },
      emailTemplateOverride: { findMany: jest.fn().mockRejectedValue(new Error('db down')) },
    };
    const message = await service(prisma).compose('staff.sign-in-code', 'daniel@studipod.com', {
      firstName: 'Daniel',
      code: '042917',
      minutes: '10',
    });
    expect(message.to).toBe('daniel@studipod.com');
    expect(message.subject).toBe('042917 is your StudiPod Admin sign-in code');
    expect(message.html).toContain('Contact Center');
  });

  it('uses saved branding and wording, and caches them until invalidated', async () => {
    const prisma = {
      emailBranding: { findUnique: jest.fn().mockResolvedValue(row) },
      emailTemplateOverride: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ key: 'staff.sign-in-code', fields: { heading: 'Your code' } }]),
      },
    };
    const content = service(prisma);
    const data = { firstName: 'Daniel', code: '042917', minutes: '10' };
    const message = await content.compose('staff.sign-in-code', 'd@studipod.com', data);
    expect(message.html).toContain('Your code');
    expect(message.html).toContain('https://cdn.studipod.com/email/staff/logo-1.png');
    expect(message.html).not.toContain('banner-staff.png');
    expect(message.text).toContain('Call us: 0800 000 000');
    expect(message.text).toContain('X: https://x.com/studipod');
    expect(message.text).not.toContain('duplicate');
    expect(message.text).not.toContain('myspace');

    await content.compose('staff.sign-in-code', 'd@studipod.com', data);
    expect(prisma.emailBranding.findUnique).toHaveBeenCalledTimes(1);
    content.invalidate();
    await content.compose('staff.sign-in-code', 'd@studipod.com', data);
    expect(prisma.emailBranding.findUnique).toHaveBeenCalledTimes(2);
  });

  it('gives the webapp the candidate contact details', async () => {
    const prisma = { emailBranding: { findUnique: jest.fn().mockResolvedValue(null) } };
    const settings = await service(prisma).settings('candidate');
    expect(settings.contact).toMatchObject({
      supportEmail: 'support@studipod.com',
      phoneLabel: 'Contact Center',
      phone: '02013303366',
      buttonUrl: 'https://app.studipod.com/help/contact',
    });
  });
});
