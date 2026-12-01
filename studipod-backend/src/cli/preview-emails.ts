import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Logger } from '@nestjs/common';
import {
  accessRequestAlertEmail,
  accountLockedAlertEmail,
  passwordChangedEmail,
  passwordLinkEmail,
  signInCodeEmail,
} from '../modules/authentication/admin/emails/admin-email-templates';
import { type BuiltEmail, renderEmail } from '../modules/email/render-email';
import type { EmailBrand } from '../modules/email/templates/brand';

// Renders every email with sample data into ./email-previews (ignored by Git).
// Usage (after "pnpm build"): pnpm email:preview, then open email-previews/index.html.

const OUTPUT_DIR = resolve(process.cwd(), 'email-previews');
const LOCAL_LOGO = resolve(
  process.cwd(),
  '../studipod-admin-dashboard/public/logos/studipod-logo.png',
);

const brand: EmailBrand = {
  productName: 'StudiPod',
  // Local file so the preview shows the logo without a public URL.
  logoUrl: pathToFileURL(LOCAL_LOGO).href,
  supportEmail: 'support@studipod.com',
};
const daniel = { email: 'daniel.ubani@studipod.com', firstName: 'Daniel' };
const sampleLink = 'https://admin.studipod.com/reset-password?token=sample-token';

const samples: Record<string, BuiltEmail> = {
  'sign-in-code': signInCodeEmail(brand, daniel, '042917', 10),
  'password-setup': passwordLinkEmail(brand, daniel, sampleLink, 'setup', '72 hours'),
  'password-reset': passwordLinkEmail(brand, daniel, sampleLink, 'reset', '30 minutes'),
  'password-changed': passwordChangedEmail(brand, daniel, new Date('2026-12-01T10:15:00Z')),
  'account-locked-alert': accountLockedAlertEmail(brand, daniel, {
    email: 'ada.lovelace@studipod.com',
    lockedUntil: new Date('2026-12-01T10:30:00Z'),
    ipAddress: '203.0.113.7',
  }),
  'access-request-alert': accessRequestAlertEmail(
    brand,
    daniel,
    { email: 'nora.okafor@studipod.com', firstName: 'Nora', lastName: 'Okafor' },
    'https://admin.studipod.com',
  ),
};

async function run(): Promise<void> {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const links: string[] = [];
  for (const [name, email] of Object.entries(samples)) {
    const message = await renderEmail(daniel.email, email);
    writeFileSync(join(OUTPUT_DIR, `${name}.html`), message.html, 'utf8');
    writeFileSync(
      join(OUTPUT_DIR, `${name}.txt`),
      `Subject: ${message.subject}\n\n${message.text}\n`,
      'utf8',
    );
    links.push(
      `<li><a href="${name}.html">${message.subject}</a> · <a href="${name}.txt">plain text</a></li>`,
    );
  }
  writeFileSync(
    join(OUTPUT_DIR, 'index.html'),
    `<!doctype html><meta charset="utf-8"><title>StudiPod email previews</title><body style="font-family:system-ui;padding:24px"><h1>StudiPod email previews</h1><ul>${links.join('')}</ul></body>`,
    'utf8',
  );
  new Logger('email-preview').log(
    `Wrote ${links.length} emails to ${join(OUTPUT_DIR, 'index.html')}`,
  );
}

run().catch((error: unknown) => {
  new Logger('email-preview').error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
