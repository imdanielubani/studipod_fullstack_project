import { parseInput } from '../../../cli/create-administrator.input';
import { findSecretProblems } from '../auth-secrets.check';
import { escapeHtml, passwordLinkEmail, signInCodeEmail } from './admin-auth.emails';
import { maskEmail, normaliseEmail } from './admin-sign-in.service';

describe('admin auth helpers', () => {
  it('masks emails the same way as the dashboard', () => {
    expect(maskEmail('daniel.ubani@studipod.com')).toBe('d••••@studipod.com');
    expect(maskEmail('no-at-sign')).toBe('••••');
    expect(normaliseEmail('  Daniel.Ubani@StudiPod.com ')).toBe('daniel.ubani@studipod.com');
  });

  it('escapes HTML in emails and keeps the code in the subject and body', () => {
    expect(escapeHtml(`<b>"Tom" & 'Jerry'</b>`)).toBe(
      '&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jerry&#39;&lt;/b&gt;',
    );
    const email = signInCodeEmail({ email: 'a@studipod.com', firstName: '<script>' }, '042917', 10);
    expect(email.subject).toBe('042917 is your StudiPod Admin sign-in code');
    expect(email.text).toContain('expires in 10 minutes');
    expect(email.html).not.toContain('<script>');
    expect(email.html).toContain('&lt;script&gt;');
  });

  it('writes reset and setup emails with the link and lifetime', () => {
    const reset = passwordLinkEmail(
      { email: 'a@studipod.com', firstName: 'Ada' },
      'https://x/reset?token=t',
      'reset',
      '30 minutes',
    );
    expect(reset.subject).toBe('Reset your StudiPod Admin password');
    expect(reset.text).toContain('https://x/reset?token=t');
    expect(reset.text).toContain('30 minutes');
    const setup = passwordLinkEmail(
      { email: 'a@studipod.com', firstName: 'Ada' },
      'https://x',
      'setup',
      '72 hours',
    );
    expect(setup.subject).toBe('Set up your StudiPod Admin account');
  });

  it('accepts local secrets but rejects placeholders and short values when deployed', () => {
    expect(findSecretProblems({ A: 'short' }, false)).toEqual([]);
    expect(findSecretProblems({ A: '' }, false)).toEqual(['A is not set']);
    expect(findSecretProblems({ A: 'change-me-run-generate-secrets-xxxxxxxx' }, true)).toEqual([
      'A still contains a placeholder',
    ]);
    expect(findSecretProblems({ A: 'too-short' }, true)).toEqual([
      'A must be at least 32 characters',
    ]);
    expect(findSecretProblems({ A: 'k'.repeat(48) }, true)).toEqual([]);
  });

  it('validates the create-administrator command input', () => {
    const args = [
      '--email',
      ' Jane.Doe@StudiPod.com ',
      '--first-name',
      'Jane',
      '--last-name',
      'Doe',
    ];
    expect(parseInput(args, 'studipod.com')).toEqual({
      email: 'jane.doe@studipod.com',
      firstName: 'Jane',
      lastName: 'Doe',
      role: 'super-admin',
    });
    expect(() =>
      parseInput(
        ['--email', 'jane@gmail.com', '--first-name', 'J', '--last-name', 'D'],
        'studipod.com',
      ),
    ).toThrow('@studipod.com');
    expect(() => parseInput(['--email', 'jane@studipod.com'], 'studipod.com')).toThrow(
      '--first-name',
    );
    expect(() => parseInput(['--unknown', 'x'], 'studipod.com')).toThrow();
  });
});
