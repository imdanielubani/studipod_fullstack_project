import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Logger } from '@nestjs/common';
import { defaultBranding } from '../modules/email/content/branding-defaults';
import { renderTemplate } from '../modules/email/content/render-template';
import { EMAIL_TEMPLATES, resolveCopy } from '../modules/email/content/template-registry';
import type { EmailAudience, EmailBrand } from '../modules/email/templates/brand';

// Renders every email with its sample data and the default branding into
// ./email-previews (ignored by Git). Wording saved in the dashboard is not used
// here. Usage (after "pnpm build"): pnpm email:preview, then open
// email-previews/index.html.

const OUTPUT_DIR = resolve(process.cwd(), 'email-previews');
// The dashboard's public folder, so the preview shows the images without a server.
const ASSETS = pathToFileURL(resolve(process.cwd(), '../studipod-admin-dashboard/public')).href;

function brandFor(audience: EmailAudience): EmailBrand {
  return {
    ...defaultBranding(audience, {
      webappUrl: 'https://app.studipod.com',
      supportEmail: 'support@studipod.com',
    }),
    productName: 'StudiPod',
    audience,
    logoUrl: `${ASSETS}/logos/studipod-logo.png`,
    logoOnDarkUrl: `${ASSETS}/logos/studipod-logo-reverse.png`,
    logoWidth: 1470,
    logoHeight: 261,
    bannerUrl: `${ASSETS}/email/banner-${audience}.png`,
    assetsUrl: ASSETS,
  };
}

async function run(): Promise<void> {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const links: string[] = [];
  for (const template of EMAIL_TEMPLATES) {
    const email = await renderTemplate(
      template,
      resolveCopy(template, {}),
      brandFor(template.audience),
      template.sample,
    );
    const name = template.key;
    writeFileSync(join(OUTPUT_DIR, `${name}.html`), email.html, 'utf8');
    writeFileSync(
      join(OUTPUT_DIR, `${name}.txt`),
      `Subject: ${email.subject}\n\n${email.text}\n`,
      'utf8',
    );
    links.push(
      `<li>${template.audience}: <a href="${name}.html">${email.subject}</a> · <a href="${name}.txt">plain text</a></li>`,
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
