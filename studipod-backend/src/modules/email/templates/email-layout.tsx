import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from '@react-email/components';
import type { ReactNode } from 'react';
import { EMAIL_COLORS as C, EMAIL_FONT_STACK, EMAIL_MONO_STACK, type EmailBrand } from './brand';

// Shared StudiPod email building blocks. Styles are inline because many email
// clients ignore <style> blocks; widths are fixed at 560px with fluid fallback.

const LOGO_WIDTH = 148;
const LOGO_HEIGHT = Math.round((LOGO_WIDTH * 261) / 1470);

interface EmailLayoutProps {
  readonly brand: EmailBrand;
  /** Inbox preview line shown after the subject. */
  readonly preview: string;
  readonly heading: string;
  /** Why the recipient got this email (footer). */
  readonly reason: string;
  readonly children: ReactNode;
}

export function EmailLayout({ brand, preview, heading, reason, children }: EmailLayoutProps) {
  return (
    <Html lang="en">
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light only" />
        <meta name="supported-color-schemes" content="light only" />
      </Head>
      <Preview>{preview}</Preview>
      <Body
        style={{
          backgroundColor: C.page,
          margin: 0,
          padding: '32px 12px',
          fontFamily: EMAIL_FONT_STACK,
        }}
      >
        <Container style={{ maxWidth: '560px', width: '100%', margin: '0 auto' }}>
          <Section style={{ padding: '0 8px 20px' }}>
            <Img
              src={brand.logoUrl}
              width={LOGO_WIDTH}
              height={LOGO_HEIGHT}
              alt={brand.productName}
              style={{ display: 'block', color: C.brandDark, fontSize: '22px', fontWeight: 700 }}
            />
          </Section>
          <Section
            style={{
              backgroundColor: C.surface,
              border: `1px solid ${C.border}`,
              borderTop: `4px solid ${C.brand}`,
              borderRadius: '12px',
              padding: '32px 32px 28px',
            }}
          >
            <Heading
              as="h1"
              style={{
                margin: '0 0 16px',
                color: C.brandDark,
                fontSize: '22px',
                lineHeight: '30px',
                fontWeight: 700,
              }}
            >
              {heading}
            </Heading>
            {children}
          </Section>
          <Section style={{ padding: '20px 8px 0' }}>
            <Text style={footerText}>{reason}</Text>
            {brand.supportEmail ? (
              <Text style={footerText}>
                Questions? Contact{' '}
                <Link
                  href={`mailto:${brand.supportEmail}`}
                  style={{ color: C.textSecondary, textDecoration: 'underline' }}
                >
                  {brand.supportEmail}
                </Link>
                .
              </Text>
            ) : null}
            <Text style={footerText}>
              © {new Date().getUTCFullYear()} {brand.productName}
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

const footerText = {
  margin: '0 0 6px',
  color: C.textTertiary,
  fontSize: '12px',
  lineHeight: '18px',
} as const;

export function Paragraph({
  children,
  muted = false,
}: {
  readonly children: ReactNode;
  readonly muted?: boolean;
}) {
  return (
    <Text
      style={{
        margin: '0 0 16px',
        color: muted ? C.textSecondary : C.textPrimary,
        fontSize: muted ? '14px' : '16px',
        lineHeight: muted ? '22px' : '26px',
      }}
    >
      {children}
    </Text>
  );
}

/** Primary call to action, with the raw link underneath for clients that block buttons. */
export function PrimaryButton({ href, label }: { readonly href: string; readonly label: string }) {
  return (
    <Section style={{ margin: '8px 0 24px' }}>
      <Button
        href={href}
        style={{
          backgroundColor: C.brand,
          color: C.textOnBrand,
          borderRadius: '8px',
          padding: '13px 24px',
          fontSize: '16px',
          fontWeight: 600,
          textDecoration: 'none',
          display: 'inline-block',
        }}
      >
        {label}
      </Button>
      <Text
        style={{ margin: '16px 0 0', color: C.textTertiary, fontSize: '13px', lineHeight: '20px' }}
      >
        If the button does not work, copy this link into your browser:
        <br />
        <Link href={href} style={{ color: C.brand, wordBreak: 'break-all' }}>
          {href}
        </Link>
      </Text>
    </Section>
  );
}

/** Large, spaced one-time code that is easy to read and copy. */
export function CodeBox({ code }: { readonly code: string }) {
  return (
    <Section
      style={{
        backgroundColor: C.brandSoft,
        border: `1px solid ${C.border}`,
        borderRadius: '10px',
        padding: '18px 12px',
        margin: '4px 0 24px',
        textAlign: 'center',
      }}
    >
      <Text
        style={{
          margin: 0,
          color: C.brandDark,
          fontFamily: EMAIL_MONO_STACK,
          fontSize: '34px',
          lineHeight: '40px',
          fontWeight: 700,
          letterSpacing: '10px',
        }}
      >
        {code}
      </Text>
    </Section>
  );
}

/** Label/value rows for security alerts. */
export function DetailList({ rows }: { readonly rows: readonly (readonly [string, string])[] }) {
  return (
    <Section
      style={{
        backgroundColor: C.page,
        borderRadius: '10px',
        padding: '14px 18px',
        margin: '0 0 20px',
      }}
    >
      {rows.map(([label, value]) => (
        <Text
          key={label}
          style={{ margin: '4px 0', fontSize: '14px', lineHeight: '22px', color: C.textPrimary }}
        >
          <span style={{ color: C.textTertiary }}>{label}: </span>
          {value}
        </Text>
      ))}
    </Section>
  );
}

/** Highlighted "if this wasn't you" notice. */
export function SecurityNotice({ children }: { readonly children: ReactNode }) {
  return (
    <Section
      style={{
        backgroundColor: C.warningSoft,
        border: `1px solid ${C.warningBorder}`,
        borderRadius: '10px',
        padding: '12px 16px',
        margin: '0 0 8px',
      }}
    >
      <Text style={{ margin: 0, color: C.textPrimary, fontSize: '14px', lineHeight: '22px' }}>
        {children}
      </Text>
    </Section>
  );
}

export function Divider() {
  return <Hr style={{ borderColor: C.border, margin: '8px 0 20px' }} />;
}
