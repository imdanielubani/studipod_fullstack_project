import type { EmailMessage } from '../../email/email.service';

// Plain, accessible transactional emails. Every value interpolated into HTML is escaped.

interface Recipient {
  readonly email: string;
  readonly firstName: string;
}

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character);
}

function layout(paragraphs: readonly string[]): string {
  const body = paragraphs
    .map((paragraph) => `<p style="margin:0 0 16px">${paragraph}</p>`)
    .join('');
  return `<!doctype html><html lang="en"><body style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#0f172a;max-width:560px;margin:0 auto;padding:24px">${body}<p style="margin:24px 0 0;color:#475569;font-size:14px">StudiPod Admin</p></body></html>`;
}

function link(url: string, label: string): string {
  return `<a href="${escapeHtml(url)}" style="color:#1d4ed8">${escapeHtml(label)}</a>`;
}

function formatTime(date: Date): string {
  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export function signInCodeEmail(to: Recipient, code: string, validMinutes: number): EmailMessage {
  const greeting = `Hi ${to.firstName},`;
  const lines = [
    `Your StudiPod Admin sign-in code is ${code}.`,
    `It expires in ${validMinutes} minutes. If you did not try to sign in, change your password and tell a Super Admin.`,
  ];
  return {
    to: to.email,
    subject: `${code} is your StudiPod Admin sign-in code`,
    text: [greeting, ...lines].join('\n\n'),
    html: layout([
      escapeHtml(greeting),
      `Your StudiPod Admin sign-in code is <strong style="font-size:24px;letter-spacing:4px">${escapeHtml(code)}</strong>.`,
      escapeHtml(lines[1] ?? ''),
    ]),
  };
}

export function passwordLinkEmail(
  to: Recipient,
  url: string,
  kind: 'reset' | 'setup',
  validFor: string,
): EmailMessage {
  const greeting = `Hi ${to.firstName},`;
  const intro =
    kind === 'reset'
      ? 'We received a request to reset your StudiPod Admin password.'
      : 'An account has been created for you on StudiPod Admin. Set your password to get started.';
  const action = kind === 'reset' ? 'Reset your password' : 'Set your password';
  const footer =
    kind === 'reset'
      ? `This link works once and expires in ${validFor}. If you did not ask for it, you can ignore this email.`
      : `This link works once and expires in ${validFor}.`;
  return {
    to: to.email,
    subject:
      kind === 'reset'
        ? 'Reset your StudiPod Admin password'
        : 'Set up your StudiPod Admin account',
    text: [greeting, intro, `${action}: ${url}`, footer].join('\n\n'),
    html: layout([escapeHtml(greeting), escapeHtml(intro), link(url, action), escapeHtml(footer)]),
  };
}

export function passwordChangedEmail(to: Recipient, at: Date): EmailMessage {
  const greeting = `Hi ${to.firstName},`;
  const lines = [
    `Your StudiPod Admin password was changed on ${formatTime(at)}. You have been signed out everywhere.`,
    'If this was not you, contact a Super Admin immediately.',
  ];
  return {
    to: to.email,
    subject: 'Your StudiPod Admin password was changed',
    text: [greeting, ...lines].join('\n\n'),
    html: layout([greeting, ...lines].map(escapeHtml)),
  };
}

export function accountLockedAlertEmail(
  to: Recipient,
  locked: { email: string; lockedUntil: Date; ipAddress: string | null },
): EmailMessage {
  const lines = [
    `The administrator account ${locked.email} was locked after repeated failed sign-in attempts.`,
    `It unlocks automatically at ${formatTime(locked.lockedUntil)}.`,
    `Last attempt from IP address ${locked.ipAddress ?? 'unknown'}. Review the audit log if this looks unexpected.`,
  ];
  return {
    to: to.email,
    subject: `Admin account locked: ${locked.email}`,
    text: [`Hi ${to.firstName},`, ...lines].join('\n\n'),
    html: layout([`Hi ${to.firstName},`, ...lines].map(escapeHtml)),
  };
}

export function accessRequestAlertEmail(
  to: Recipient,
  requester: { email: string; firstName: string; lastName: string },
  reviewUrl: string,
): EmailMessage {
  const who = `${requester.firstName} ${requester.lastName} (${requester.email})`;
  const lines = [
    `${who} has asked for access to StudiPod Admin.`,
    'Review the request and assign a role if appropriate.',
  ];
  return {
    to: to.email,
    subject: `Admin access request from ${requester.email}`,
    text: [`Hi ${to.firstName},`, ...lines, `Open StudiPod Admin: ${reviewUrl}`].join('\n\n'),
    html: layout([
      ...[`Hi ${to.firstName},`, ...lines].map(escapeHtml),
      link(reviewUrl, 'Open StudiPod Admin'),
    ]),
  };
}
