import type { BuiltEmail } from '../../../email/render-email';
import type { EmailBrand } from '../../../email/templates/brand';
import {
  CodeBox,
  EmailLayout,
  Paragraph,
  SecurityNotice,
} from '../../../email/templates/email-layout';

const ADMIN_REASON = 'You are receiving this email because you have a StudiPod Admin account.';

/** The code an administrator enters to confirm a sensitive change to a candidate account. */
export function actionCodeEmail(
  brand: EmailBrand,
  to: { readonly firstName: string },
  code: string,
  actionPhrase: string,
  validMinutes: number,
): BuiltEmail {
  const warning =
    'Didn’t ask for this? Someone may be using your account. Change your password now and tell a Super Admin.';
  return {
    subject: `${code} is your StudiPod Admin confirmation code`,
    element: (
      <EmailLayout
        brand={brand}
        preview={`Your code to confirm ${actionPhrase} is ${code}`}
        heading="Confirm this change"
        reason={ADMIN_REASON}
      >
        <Paragraph>Hi {to.firstName},</Paragraph>
        <Paragraph>Enter this code in StudiPod Admin to confirm {actionPhrase}.</Paragraph>
        <CodeBox code={code} />
        <Paragraph muted>
          The code expires in {validMinutes} minutes and works once. StudiPod will never ask you for
          it by phone or chat.
        </Paragraph>
        <SecurityNotice>{warning}</SecurityNotice>
      </EmailLayout>
    ),
    text: [
      `Hi ${to.firstName},`,
      `Your StudiPod Admin code to confirm ${actionPhrase} is ${code}.`,
      `It expires in ${validMinutes} minutes and works once. StudiPod will never ask you for it by phone or chat.`,
      warning,
    ].join('\n\n'),
  };
}
