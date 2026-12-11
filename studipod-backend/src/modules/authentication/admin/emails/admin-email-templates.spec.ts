import { renderEmail } from '../../../email/render-email';
import type { EmailBrand } from '../../../email/templates/brand';
import {
  accessRequestAlertEmail,
  accountLockedAlertEmail,
  passwordChangedEmail,
  passwordLinkEmail,
  signInCodeEmail,
} from './admin-email-templates';

const brand: EmailBrand = {
  productName: 'StudiPod',
  logoUrl: 'https://admin.studipod.com/logos/studipod-logo.png',
  supportEmail: 'support@studipod.com',
};
const daniel = { email: 'daniel.ubani@studipod.com', firstName: 'Daniel' };

describe('StudiPod Admin email templates', () => {
  it('renders the branded layout with logo, heading and support footer', async () => {
    const message = await renderEmail(daniel.email, signInCodeEmail(brand, daniel, '042917', 10));
    expect(message.to).toBe(daniel.email);
    expect(message.html).toContain('src="https://admin.studipod.com/logos/studipod-logo.png"');
    expect(message.html).toContain('alt="StudiPod"');
    expect(message.html).toContain('#2563eb');
    expect(message.html).toContain('mailto:support@studipod.com');
    expect(message.html).toMatch(/<html[^>]*lang="en"/);
  });

  it('shows the sign-in code in the subject, the code box and the plain text', async () => {
    const message = await renderEmail(daniel.email, signInCodeEmail(brand, daniel, '042917', 10));
    expect(message.subject).toBe('042917 is your StudiPod Admin sign-in code');
    expect(message.html).toContain('042917');
    expect(message.text).toContain('Your StudiPod Admin sign-in code is 042917.');
    expect(message.text).toContain('expires in 10 minutes');
  });

  it('escapes names, so a crafted name cannot inject markup', async () => {
    const attacker = { email: 'x@studipod.com', firstName: '<img src=x onerror=alert(1)>' };
    const message = await renderEmail(
      attacker.email,
      signInCodeEmail(brand, attacker, '111111', 10),
    );
    expect(message.html).not.toContain('<img src=x');
    expect(message.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('builds reset and setup emails with a button and the raw link', async () => {
    const url = 'https://admin.studipod.com/reset-password?token=abc_123';
    const reset = await renderEmail(
      daniel.email,
      passwordLinkEmail(brand, daniel, url, 'reset', '30 minutes'),
    );
    expect(reset.subject).toBe('Reset your StudiPod Admin password');
    expect(reset.html).toContain(`href="${url}"`);
    expect(reset.html).toContain('Reset password');
    expect(reset.text).toContain(`Reset password: ${url}`);
    expect(reset.text).toContain('expires in 30 minutes');

    const setup = await renderEmail(
      daniel.email,
      passwordLinkEmail(brand, daniel, url, 'setup', '72 hours'),
    );
    expect(setup.subject).toBe('Set up your StudiPod Admin account');
    expect(setup.html).toContain('Welcome to StudiPod Admin');
    expect(setup.text).toContain(`Set your password: ${url}`);
  });

  it('confirms a password change with the time in UTC', async () => {
    const message = await renderEmail(
      daniel.email,
      passwordChangedEmail(brand, daniel, new Date('2026-12-01T10:15:30Z')),
    );
    expect(message.subject).toBe('Your StudiPod Admin password was changed');
    expect(message.text).toContain('2026-12-01 10:15 UTC');
    expect(message.html).toContain('signed out on every device');
  });

  it('lists the details of a locked account for Super Admins', async () => {
    const message = await renderEmail(
      daniel.email,
      accountLockedAlertEmail(brand, daniel, {
        email: 'ada@studipod.com',
        lockedUntil: new Date('2026-12-01T10:30:00Z'),
        ipAddress: null,
      }),
    );
    expect(message.subject).toBe('Admin account locked: ada@studipod.com');
    expect(message.text).toContain('Unlocks at: 2026-12-01 10:30 UTC');
    expect(message.text).toContain('Last attempt from: Unknown IP address');
    expect(message.html).toContain('Super Admin');
  });

  it('describes an access request with a link to the console', async () => {
    const message = await renderEmail(
      daniel.email,
      accessRequestAlertEmail(
        brand,
        daniel,
        { email: 'nora@studipod.com', firstName: 'Nora', lastName: 'Okafor' },
        'https://admin.studipod.com',
      ),
    );
    expect(message.subject).toBe('Admin access request from nora@studipod.com');
    expect(message.text).toContain('Name: Nora Okafor');
    expect(message.html).toContain('href="https://admin.studipod.com"');
  });

  it('leaves out the support line when no support address is set', async () => {
    const message = await renderEmail(
      daniel.email,
      signInCodeEmail({ ...brand, supportEmail: '' }, daniel, '042917', 10),
    );
    expect(message.html).not.toContain('mailto:');
  });
});
