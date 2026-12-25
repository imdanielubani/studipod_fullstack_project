import { ApiError } from '@/services/http/api-error';

import { isDark, textOn, tint } from '@/features/email-settings/lib/colors';
import { fillPlaceholders, placeholdersIn } from '@/features/email-settings/lib/placeholders';
import {
  EMAIL_LIMITS,
  EMAIL_SETTINGS_ERROR_CODES as CODES,
  SOCIAL_LABELS,
  brandingInputSchema,
  type Audience,
  type Branding,
  type BrandingInput,
  type EmailSettingsApi,
  type ImageKind,
  type RenderedEmail,
  type TemplateDetail,
  type TemplateSummary,
} from '@/features/email-settings/api/contract';
import { MOCK_TEMPLATE_DEFINITIONS } from '@tests/fixtures/email-settings/mock-email-templates';
import type { MockTemplateDefinition } from '@tests/fixtures/email-settings/mock-email-types';

/**
 * Test-only email settings API. Data lives
 * in memory for the page load and follows the backend's rules: required
 * fields, length limits, known placeholders only, branding checks and image
 * limits. Previews are a close approximation of the real email.
 */
const LATENCY_MS = 300;
const ADMIN_NAME = 'Daniel Ubani';
const ADMIN_EMAIL = 'daniel.ubani@studipod.com';
const TEST_WAIT_MS = 30_000;
const SKIPPED_IN_BODY = new Set(['subject', 'preview', 'eyebrow', 'heading', 'reason']);

function fail(status: number, code: string, message: string, meta: object = {}): never {
  throw new ApiError({ status, code, message, requestId: 'mock_req', meta: { ...meta } });
}

const escape = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

type SavedCopy = { fields: Record<string, string>; updatedAt: string };
type BrandingState = BrandingInput & {
  logo: { url: string; custom: boolean };
  banner: { url: string; custom: boolean };
  customised: boolean;
  updatedAt: string | null;
};

function defaultBranding(audience: Audience): BrandingState {
  const contact = {
    heading: 'Need help?',
    supportEmail: 'support@studipod.com',
    phoneLabel: 'Contact Center',
    phone: '02013303366',
  };
  const images = {
    logo: { url: '/logos/studipod-logo.png', custom: false },
    banner: { url: `/email/banner-${audience}.png`, custom: false },
    customised: false,
    updatedAt: null,
    socials: [],
    footerText: '',
    showBanner: true,
  };
  return audience === 'candidate'
    ? {
        ...images,
        colors: {
          page: '#2563eb',
          header: '#ffffff',
          banner: '#eff6ff',
          accent: '#2563eb',
          footer: '#172554',
        },
        contact: {
          ...contact,
          buttonLabel: 'Contact support',
          buttonUrl: 'http://localhost:3100/help/contact',
        },
      }
    : {
        ...images,
        colors: {
          page: '#e2e8f0',
          header: '#172554',
          banner: '#f1f5f9',
          accent: '#1d4ed8',
          footer: '#0f172a',
        },
        contact: {
          ...contact,
          buttonLabel: 'Email support',
          buttonUrl: 'mailto:support@studipod.com',
        },
      };
}

function definition(key: string): MockTemplateDefinition {
  const found = MOCK_TEMPLATE_DEFINITIONS.find((template) => template.key === key);
  if (!found) fail(404, CODES.notFound, 'We couldn’t find this email.');
  return found;
}

/** Same checks as the backend; the first problem wins. */
function checkFields(template: MockTemplateDefinition, fields: Readonly<Record<string, string>>) {
  const variables = new Set(template.variables.map((variable) => variable.name));
  for (const [key, value] of Object.entries(fields)) {
    const field = template.fields.find((item) => item.key === key);
    const invalid = (meta: object, message: string): never =>
      fail(400, CODES.templateInvalid, message, { field: key, ...meta });
    if (!field) return invalid({ problem: 'UNKNOWN_FIELD' }, 'This email has no such field.');
    if (field.required && !value.trim()) invalid({ problem: 'REQUIRED' }, 'This can’t be empty.');
    const maxLength = field.kind === 'line' ? EMAIL_LIMITS.line : EMAIL_LIMITS.text;
    if (value.length > maxLength) {
      invalid({ problem: 'TOO_LONG', maxLength }, `Keep it to ${maxLength} characters.`);
    }
    const unknown = placeholdersIn(value).find((name) => !variables.has(name));
    if (unknown) {
      invalid(
        { problem: 'UNKNOWN_VARIABLE', variable: unknown },
        `This email has no {{${unknown}}} placeholder.`,
      );
    }
  }
}

function normalise(template: MockTemplateDefinition, fields: Readonly<Record<string, string>>) {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields)) {
    const kind = template.fields.find((field) => field.key === key)?.kind;
    const unified = value.replace(/\r\n?/g, '\n');
    result[key] = (kind === 'line' ? unified.replace(/\s*\n\s*/g, ' ') : unified).trim();
  }
  return result;
}

function checkBranding(input: unknown): BrandingInput {
  const parsed = brandingInputSchema.safeParse(input);
  if (!parsed.success) fail(400, CODES.validation, 'Check the highlighted settings.');
  return parsed.data;
}

const paragraphs = (value: string, muted = false) =>
  value
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map(
      (part) =>
        `<p style="margin:0 0 16px;white-space:pre-line;font-size:${muted ? 14 : 16}px;line-height:${muted ? 22 : 26}px;color:${muted ? '#475569' : '#0f172a'}">${escape(part)}</p>`,
    )
    .join('');

function button(label: string, href: string, accent: string) {
  return `<a href="${escape(href)}" style="display:inline-block;background:${accent};color:${textOn(accent)};border-radius:10px;padding:13px 24px;font-weight:700;text-decoration:none;white-space:nowrap">${escape(label)}</a>`;
}

/** An approximation of the real email layout, built from escaped text. */
function renderPreview(
  template: MockTemplateDefinition,
  copy: Record<string, string>,
  branding: BrandingState,
): RenderedEmail {
  const data = template.sample;
  const filled = Object.fromEntries(
    Object.entries(copy).map(([key, value]) => [key, fillPlaceholders(value, data)]),
  );
  const { colors, contact } = branding;
  const body: string[] = [];
  for (const field of template.fields) {
    if (SKIPPED_IN_BODY.has(field.key) || field.key.startsWith('subject')) continue;
    const value = filled[field.key] ?? '';
    if (field.key === 'buttonLabel') {
      if (value && data.link)
        body.push(`<p style="margin:4px 0 24px">${button(value, data.link, colors.accent)}</p>`);
      continue;
    }
    body.push(paragraphs(value, field.key.startsWith('note') || field.key === 'ignore'));
    if (field.key === 'intro' && data.code) {
      body.push(
        `<div style="margin:4px 0 24px;padding:18px;border:2px dashed ${tint(colors.accent, 0.55)};border-radius:12px;background:${tint(colors.accent, 0.92)};text-align:center;font:700 34px monospace;letter-spacing:10px;color:#0f172a">${escape(data.code)}</div>`,
      );
    }
  }
  const footerInk = isDark(colors.footer) ? '#e2e8f0' : '#475569';
  const socials = branding.socials
    .map(
      (link) =>
        `<a href="${escape(link.url)}" style="color:${footerInk};margin-right:10px">${SOCIAL_LABELS[link.platform]}</a>`,
    )
    .join('');
  const help = [
    contact.heading
      ? `<p style="margin:0 0 6px;font-weight:700;font-size:17px">${escape(contact.heading)}</p>`
      : '',
    contact.phone
      ? `<p style="margin:0 0 4px;color:#475569;font-size:14px">${escape(contact.phoneLabel ? `${contact.phoneLabel}: ` : '')}<a href="tel:${escape(contact.phone)}" style="color:${colors.accent};font-weight:600">${escape(contact.phone)}</a></p>`
      : '',
    contact.supportEmail
      ? `<p style="margin:0 0 4px;font-size:14px"><a href="mailto:${escape(contact.supportEmail)}" style="color:${colors.accent};font-weight:600">${escape(contact.supportEmail)}</a></p>`
      : '',
    contact.buttonLabel && contact.buttonUrl
      ? `<p style="margin:14px 0 0">${button(contact.buttonLabel, contact.buttonUrl, colors.accent)}</p>`
      : '',
  ].join('');
  const subject = filled.subject ?? filled.subjectOnProfile ?? '';
  const previewText = filled.preview ?? filled.introOnProfile ?? filled.heading ?? '';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:32px 12px;background:${colors.page};font-family:Inter,Arial,sans-serif">
<div style="max-width:600px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden">
<div style="background:${colors.header};padding:22px 32px"><img src="${escape(branding.logo.url)}" alt="StudiPod" height="30" style="display:block;height:30px;${isDark(colors.header) && !branding.logo.custom ? 'filter:brightness(0) invert(1);' : ''}"></div>
${branding.showBanner ? `<img src="${escape(branding.banner.url)}" alt="" style="display:block;width:100%;height:auto">` : ''}
<div style="background:${colors.banner};padding:28px 32px 26px">
${filled.eyebrow ? `<span style="display:inline-block;margin-bottom:14px;background:${colors.accent};color:${textOn(colors.accent)};border-radius:6px;padding:5px 10px;font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase">${escape(filled.eyebrow)}</span>` : ''}
<h1 style="margin:0;color:${textOn(colors.banner)};font-size:26px;line-height:34px;font-weight:800">${escape(filled.heading ?? '')}</h1></div>
<div style="padding:28px 32px 4px">${body.join('')}</div>
${help ? `<div style="padding:8px 32px 32px"><div style="background:${tint(colors.accent, 0.93)};border:1px solid ${tint(colors.accent, 0.75)};border-radius:14px;padding:20px 22px">${help}</div></div>` : ''}
<div style="background:${colors.footer};padding:28px 32px;color:${footerInk};font-size:12px;line-height:18px">
${socials ? `<p style="margin:0 0 14px">${socials}</p>` : ''}
${filled.reason ? `<p style="margin:0 0 6px">${escape(filled.reason)}</p>` : ''}
${branding.footerText ? `<p style="margin:0 0 6px">${escape(branding.footerText)}</p>` : ''}
<p style="margin:0">© ${new Date().getFullYear()} StudiPod</p></div></div></body></html>`;
  const text = [
    filled.heading,
    ...Object.entries(filled)
      .filter(([key]) => !SKIPPED_IN_BODY.has(key) && !key.startsWith('subject'))
      .map(([, value]) => value),
  ]
    .filter(Boolean)
    .join('\n\n');
  return { subject, previewText, html, text };
}

export function createMockEmailSettingsApi({
  latencyMs = LATENCY_MS,
  testWaitMs = TEST_WAIT_MS,
}: { latencyMs?: number; testWaitMs?: number } = {}): EmailSettingsApi {
  const wait = () => new Promise((resolve) => setTimeout(resolve, latencyMs));
  const saved = new Map<string, SavedCopy>();
  const brandings = new Map<Audience, BrandingState>(
    (['candidate', 'staff'] as const).map((audience) => [audience, defaultBranding(audience)]),
  );
  let lastTestAt = 0;

  const brandingState = (audience: Audience): BrandingState =>
    brandings.get(audience) ?? defaultBranding(audience);

  const summary = (template: MockTemplateDefinition): TemplateSummary => {
    const copy = saved.get(template.key);
    return {
      key: template.key,
      audience: template.audience,
      group: template.group,
      name: template.name,
      description: template.description,
      customised: Boolean(copy),
      updatedAt: copy?.updatedAt ?? null,
      updatedBy: copy ? ADMIN_NAME : null,
    };
  };

  const copyOf = (template: MockTemplateDefinition, fields?: Readonly<Record<string, string>>) =>
    Object.fromEntries(
      template.fields.map((field) => [
        field.key,
        fields?.[field.key] ?? saved.get(template.key)?.fields[field.key] ?? field.defaultValue,
      ]),
    );

  const detail = (template: MockTemplateDefinition): TemplateDetail => {
    const copy = copyOf(template);
    return {
      ...summary(template),
      variables: template.variables.map((variable) => ({ ...variable })),
      fields: template.fields.map((field) => ({
        ...field,
        maxLength: field.kind === 'line' ? EMAIL_LIMITS.line : EMAIL_LIMITS.text,
        value: copy[field.key] ?? field.defaultValue,
      })),
    };
  };

  const brandingView = (audience: Audience): Branding => {
    const state = brandingState(audience);
    return {
      audience,
      colors: { ...state.colors },
      showBanner: state.showBanner,
      logo: { ...state.logo },
      banner: { ...state.banner },
      contact: { ...state.contact },
      socials: state.socials.map((link) => ({ ...link })),
      footerText: state.footerText,
      customised: state.customised,
      updatedAt: state.updatedAt,
      updatedBy: state.customised ? ADMIN_NAME : null,
    };
  };

  const touch = (audience: Audience, change: Partial<BrandingState>) => {
    brandings.set(audience, {
      ...brandingState(audience),
      ...change,
      customised: true,
      updatedAt: new Date().toISOString(),
    });
    return brandingView(audience);
  };

  return {
    async listTemplates() {
      await wait();
      return MOCK_TEMPLATE_DEFINITIONS.map(summary);
    },
    async getTemplate(key) {
      await wait();
      return detail(definition(key));
    },
    async saveTemplate(key, fields) {
      await wait();
      const template = definition(key);
      checkFields(template, fields);
      const clean = normalise(template, fields);
      const changed = Object.fromEntries(
        template.fields
          .filter(
            (field) => clean[field.key] !== undefined && clean[field.key] !== field.defaultValue,
          )
          .map((field) => [field.key, clean[field.key] ?? '']),
      );
      if (Object.keys(changed).length === 0) saved.delete(key);
      else saved.set(key, { fields: changed, updatedAt: new Date().toISOString() });
      return detail(template);
    },
    async resetTemplate(key) {
      await wait();
      const template = definition(key);
      saved.delete(key);
      return detail(template);
    },
    async previewTemplate(key, draft) {
      await wait();
      const template = definition(key);
      if (draft.fields) checkFields(template, draft.fields);
      const branding = draft.branding
        ? { ...brandingState(template.audience), ...checkBranding(draft.branding) }
        : brandingState(template.audience);
      return renderPreview(template, copyOf(template, draft.fields), branding);
    },
    async sendTest(key, fields) {
      await wait();
      const template = definition(key);
      if (fields) checkFields(template, fields);
      if (lastTestAt > 0 && Date.now() - lastTestAt < testWaitMs) {
        fail(429, CODES.rateLimited, 'Too many test emails. Wait a moment and try again.');
      }
      lastTestAt = Date.now();
      return { sentTo: ADMIN_EMAIL };
    },
    async getBranding(audience) {
      await wait();
      return brandingView(audience);
    },
    async saveBranding(audience, input) {
      await wait();
      const clean = checkBranding(input);
      return touch(audience, clean);
    },
    async uploadImage(audience, kind: ImageKind, file) {
      await wait();
      if (file.size > EMAIL_LIMITS.imageBytes) {
        fail(413, CODES.imageTooLarge, 'This image is too large.', {
          maxBytes: EMAIL_LIMITS.imageBytes,
        });
      }
      if (!EMAIL_LIMITS.imageTypes.includes(file.type)) {
        fail(400, CODES.imageInvalid, 'Use a PNG, JPG or WebP image.', {
          problem: 'UNSUPPORTED_FORMAT',
        });
      }
      const url =
        typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(file)
          : `/email/uploaded-${kind}.png`;
      return touch(audience, { [kind]: { url, custom: true } });
    },
    async removeImage(audience, kind) {
      await wait();
      const defaults = defaultBranding(audience);
      return touch(audience, { [kind]: { ...defaults[kind] } });
    },
  };
}
