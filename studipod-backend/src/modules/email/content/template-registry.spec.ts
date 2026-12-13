import { defaultBranding } from './branding-defaults';
import { renderTemplate } from './render-template';
import {
  changedFields,
  checkCopy,
  EMAIL_TEMPLATES,
  fillPlaceholders,
  getTemplate,
  normaliseCopy,
  placeholdersIn,
  resolveCopy,
} from './template-registry';
import type { EmailAudience, EmailBrand, EmailBrandingSettings } from '../templates/brand';

function brand(audience: EmailAudience, settings?: Partial<EmailBrandingSettings>): EmailBrand {
  return {
    ...defaultBranding(audience, {
      webappUrl: 'https://app.studipod.com',
      supportEmail: 'support@studipod.com',
    }),
    ...settings,
    productName: 'StudiPod',
    audience,
    logoUrl: 'https://admin.studipod.com/logos/studipod-logo.png',
    logoOnDarkUrl: 'https://admin.studipod.com/logos/studipod-logo-reverse.png',
    logoWidth: 1470,
    logoHeight: 261,
    bannerUrl: `https://admin.studipod.com/email/banner-${audience}.png`,
    assetsUrl: 'https://admin.studipod.com',
  };
}

describe('email template catalogue', () => {
  it('has 31 candidate and 9 staff emails with unique keys', () => {
    const keys = EMAIL_TEMPLATES.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(EMAIL_TEMPLATES.filter((t) => t.audience === 'candidate')).toHaveLength(31);
    expect(EMAIL_TEMPLATES.filter((t) => t.audience === 'staff')).toHaveLength(9);
    for (const template of EMAIL_TEMPLATES) {
      expect(template.key.startsWith(`${template.audience}.`)).toBe(true);
    }
  });

  it.each(EMAIL_TEMPLATES.map((t) => [t.key, t] as const))(
    '%s: the default wording is valid and uses only its own placeholders',
    (_key, template) => {
      const defaults = Object.fromEntries(template.fields.map((f) => [f.key, f.defaultValue]));
      expect(checkCopy(template, defaults)).toBeNull();
      for (const field of template.fields) {
        expect(field.defaultValue).not.toContain('—');
      }
      for (const variable of template.variables) {
        expect(template.sample[variable.name]).toBeDefined();
      }
    },
  );

  it.each(EMAIL_TEMPLATES.map((t) => [t.key, t] as const))(
    '%s: renders with sample data and no placeholder left over',
    async (_key, template) => {
      const email = await renderTemplate(
        template,
        resolveCopy(template, {}),
        brand(template.audience),
        template.sample,
      );
      expect(email.subject.trim()).not.toBe('');
      for (const part of [email.subject, email.previewText, email.html, email.text]) {
        expect(part).not.toMatch(/\{\{/);
      }
      expect(email.html).toMatch(/<html[^>]*lang="en"/);
      expect(email.text).toContain('Need help?');
      expect(email.text).toContain('Contact Center: 02013303366');
    },
  );

  it('puts the code in the code box and the plain text', async () => {
    const template = getTemplate('staff.sign-in-code');
    const email = await renderTemplate(template, resolveCopy(template, {}), brand('staff'), {
      firstName: 'Daniel',
      code: '042917',
      minutes: '10',
    });
    expect(email.subject).toBe('042917 is your StudiPod Admin sign-in code');
    expect(email.html).toContain('042917');
    expect(email.text).toContain('042917');
    expect(email.text).toContain('expires in 10 minutes');
  });

  it('uses saved wording over the defaults', async () => {
    const template = getTemplate('candidate.account-blocked');
    const copy = resolveCopy(template, { heading: 'Hello {{firstName}}', unknown: 'ignored' });
    const email = await renderTemplate(template, copy, brand('candidate'), { firstName: 'Ada' });
    expect(email.html).toContain('Hello Ada');
    expect(email.html).not.toContain('ignored');
  });

  it('escapes names, so a crafted name cannot inject markup', async () => {
    const template = getTemplate('candidate.account-reopened');
    const email = await renderTemplate(template, resolveCopy(template, {}), brand('candidate'), {
      firstName: '<img src=x onerror=alert(1)>',
    });
    expect(email.html).not.toContain('<img src=x');
    expect(email.html).toContain('&lt;img src=x');
  });

  it('picks the wording for each case', async () => {
    const template = getTemplate('candidate.request-added');
    const data = { ...template.sample, onProfile: 'no' };
    const email = await renderTemplate(
      template,
      resolveCopy(template, {}),
      brand('candidate'),
      data,
    );
    expect(email.subject).toBe('PLAB 1 is now on StudiPod');
    expect(email.text).toContain('You can choose it in Settings.');

    const changed = getTemplate('staff.password-changed');
    const signedIn = await renderTemplate(changed, resolveCopy(changed, {}), brand('staff'), {
      ...changed.sample,
      scope: 'other-devices',
    });
    expect(signedIn.text).toContain('signed out on your other devices');
  });
});

describe('verification emails', () => {
  async function render(key: Parameters<typeof getTemplate>[0], data: Record<string, string>) {
    const template = getTemplate(key);
    return renderTemplate(template, resolveCopy(template, {}), brand('candidate'), {
      ...template.sample,
      ...data,
    });
  }

  it('verify email: shows the code, how long it lasts and the button', async () => {
    const email = await render('candidate.verify-email', { code: '731904' });
    expect(email.subject).toBe('731904 is your StudiPod verification code');
    expect(email.previewText).toBe('Your StudiPod verification code is 731904. It lasts 24 hours.');
    expect(email.text).toContain('731904');
    expect(email.text).toContain('This code lasts 24 hours.');
    expect(email.text).toContain('Verify my email');
    expect(email.html).toContain('https://app.studipod.com/verify-email');
  });

  it('reminder: a new code, with the first or final wording', async () => {
    const first = await render('candidate.verify-email-reminder', {
      code: '552018',
      which: 'first',
    });
    expect(first.subject).toBe('Verify your StudiPod email: 552018');
    expect(first.previewText).toContain('Your new StudiPod verification code is 552018.');
    expect(first.text).toContain('haven’t verified your email address yet');
    expect(first.text).toContain('This code lasts 24 hours and replaces any code we sent before.');
    expect(first.text).not.toContain('last reminder');
    expect(first.html).toContain('https://app.studipod.com/verify-email');

    const final = await render('candidate.verify-email-reminder', {
      code: '552018',
      which: 'final',
    });
    expect(final.subject).toBe('Last reminder to verify your StudiPod email: 552018');
    expect(final.text).toContain('This is the last reminder we’ll send');
  });

  it('email verified: sends people to set-up until it is finished, then Home', async () => {
    const setUp = await render('candidate.account-verified', {
      email: 'amara.okafor@example.com',
      setUp: 'unfinished',
      link: 'https://app.studipod.com/onboarding',
    });
    expect(setUp.subject).toBe('Your StudiPod email is verified');
    expect(setUp.text).toContain('amara.okafor@example.com is now verified');
    expect(setUp.text).toContain('finish setting up your profile');
    expect(setUp.text).toContain('Finish setting up');
    expect(setUp.html).toContain('https://app.studipod.com/onboarding');
    expect(setUp.text).not.toContain('Go to StudiPod');

    const ready = await render('candidate.account-verified', {
      setUp: 'finished',
      link: 'https://app.studipod.com/home',
    });
    expect(ready.text).toContain('You’re all set.');
    expect(ready.text).toContain('Go to StudiPod');
    expect(ready.html).toContain('https://app.studipod.com/home');
    expect(ready.text).not.toContain('Finish setting up');
  });

  it('uses no long dashes anywhere in the defaults', () => {
    for (const key of [
      'candidate.verify-email',
      'candidate.verify-email-reminder',
      'candidate.account-verified',
    ] as const) {
      const template = getTemplate(key);
      const words = [template.name, template.description, ...template.fields.map((f) => f.label)];
      for (const word of words) expect(word).not.toMatch(/[—–]/);
    }
  });
});

describe('checking edited wording', () => {
  const template = getTemplate('candidate.verify-email');

  it('names the first problem', () => {
    expect(checkCopy(template, { nope: 'x' })).toEqual({ field: 'nope', problem: 'UNKNOWN_FIELD' });
    expect(checkCopy(template, { subject: '  ' })).toEqual({
      field: 'subject',
      problem: 'REQUIRED',
    });
    expect(checkCopy(template, { subject: 'x'.repeat(201) })).toEqual({
      field: 'subject',
      problem: 'TOO_LONG',
      maxLength: 200,
    });
    expect(checkCopy(template, { intro: 'Hi {{lastName}}' })).toEqual({
      field: 'intro',
      problem: 'UNKNOWN_VARIABLE',
      variable: 'lastName',
    });
    expect(
      checkCopy(template, { intro: 'Code {{ code }} for {{firstName}}', eyebrow: '' }),
    ).toBeNull();
  });

  it('keeps one-line fields on one line and unifies line breaks', () => {
    expect(normaliseCopy(template, { subject: ' A\r\nB ', intro: 'One\r\n\r\nTwo' })).toEqual({
      subject: 'A B',
      intro: 'One\n\nTwo',
    });
  });

  it('stores only what differs from the defaults', () => {
    const defaults = resolveCopy(template, {});
    expect(changedFields(template, defaults)).toEqual({});
    expect(changedFields(template, { ...defaults, heading: 'Confirm it' })).toEqual({
      heading: 'Confirm it',
    });
  });

  it('fills known placeholders and leaves unknown ones', () => {
    expect(placeholdersIn('{{a}} {{ b }} {{a}}')).toEqual(['a', 'b']);
    expect(fillPlaceholders('Hi {{ firstName }} {{other}}', { firstName: 'Ada' })).toBe(
      'Hi Ada {{other}}',
    );
  });
});

describe('email layout', () => {
  const template = getTemplate('candidate.account-reopened');
  const render = (settings?: Partial<EmailBrandingSettings>) =>
    renderTemplate(template, resolveCopy(template, {}), brand('candidate', settings), {
      firstName: 'Ada',
    });

  it('shows the banner, logo, help card and social links', async () => {
    const email = await render({
      socials: [{ platform: 'instagram', url: 'https://www.instagram.com/studipod' }],
    });
    expect(email.html).toContain('src="https://admin.studipod.com/email/banner-candidate.png"');
    expect(email.html).toContain('src="https://admin.studipod.com/logos/studipod-logo.png"');
    expect(email.html).toContain('href="tel:02013303366"');
    expect(email.html).toContain('href="mailto:support@studipod.com"');
    expect(email.html).toContain('https://app.studipod.com/help/contact');
    // The candidate footer is dark, so the light icons are used.
    expect(email.html).toContain('/email/social/on-dark/instagram.png');
    expect(email.html).toContain('href="https://www.instagram.com/studipod"');
    expect(email.text).toContain('Instagram: https://www.instagram.com/studipod');
  });

  it('hides what is turned off or empty', async () => {
    const email = await render({
      showBanner: false,
      socials: [],
      contact: {
        heading: '',
        supportEmail: '',
        phoneLabel: '',
        phone: '',
        buttonLabel: '',
        buttonUrl: '',
      },
    });
    expect(email.html).not.toContain('banner-candidate.png');
    expect(email.html).not.toContain('tel:');
    expect(email.text).not.toContain('Need help?');
  });

  it('uses the light logo and dark icons on light backgrounds', async () => {
    const base = defaultBranding('candidate', {
      webappUrl: 'https://app.studipod.com',
      supportEmail: 'support@studipod.com',
    });
    const email = await render({
      colors: { ...base.colors, header: '#0f172a', footer: '#ffffff' },
      socials: [{ platform: 'x', url: 'https://x.com/studipod' }],
    });
    expect(email.html.indexOf('studipod-logo-reverse.png')).toBeLessThan(
      email.html.indexOf('studipod-logo.png"'),
    );
    expect(email.html).toContain('/email/social/on-light/x.png');
  });
});
