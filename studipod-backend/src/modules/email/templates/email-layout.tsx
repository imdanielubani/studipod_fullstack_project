import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from '@react-email/components';
import type { CSSProperties } from 'react';
import {
  EMAIL_COLORS as C,
  EMAIL_FONT_STACK,
  EMAIL_MONO_STACK,
  isDark,
  SOCIAL_LABELS,
  textOn,
  tint,
  type EmailBrand,
} from './brand';

// The StudiPod email design: logo bar, banner, a label and heading on the banner
// colour, the message, a "Need help?" card and a footer with social links. Styles
// are inline because many email clients ignore <style> blocks. The card is 600px
// wide and shrinks on phones.

export const EMAIL_WIDTH = 600;
export const BANNER_HEIGHT = 180;
const LOGO_HEIGHT = 30;
const LOGO_MAX_WIDTH = 200;
const FOOTER_LOGO_HEIGHT = 24;
const SOCIAL_SIZE = 32;

/** One piece of an email body. The same blocks produce the HTML and the plain text. */
export type EmailBlock =
  | { readonly type: 'paragraph'; readonly text: string }
  | { readonly type: 'note'; readonly text: string }
  | { readonly type: 'code'; readonly code: string }
  | { readonly type: 'button'; readonly label: string; readonly href: string }
  | { readonly type: 'details'; readonly rows: readonly (readonly [string, string])[] }
  | { readonly type: 'notice'; readonly title: string; readonly text: string }
  | { readonly type: 'quote'; readonly text: string }
  /** One entry of a digest: what it is about, what happened and a link to it. */
  | {
      readonly type: 'update';
      readonly title: string;
      readonly text: string;
      readonly href: string;
      readonly linkLabel: string;
    };

/** The words of one email, after placeholders are filled in. */
export interface EmailDocument {
  /** Inbox preview line shown after the subject. */
  readonly preview: string;
  /** Short label on the banner, such as "SECURITY". Hidden when empty. */
  readonly eyebrow: string;
  readonly heading: string;
  readonly blocks: readonly EmailBlock[];
  /** Why the recipient got this email (footer). */
  readonly reason: string;
}

function scaledLogo(brand: EmailBrand, height: number): { width: number; height: number } {
  const ratio = brand.logoHeight > 0 ? brand.logoWidth / brand.logoHeight : 5.6;
  const width = Math.min(Math.round(height * ratio), LOGO_MAX_WIDTH);
  return { width, height: Math.round(width / ratio) };
}

export function EmailLayout({
  brand,
  document,
}: {
  readonly brand: EmailBrand;
  readonly document: EmailDocument;
}) {
  const { colors } = brand;
  const headerLogo = isDark(colors.header) ? brand.logoOnDarkUrl : brand.logoUrl;
  const logo = scaledLogo(brand, LOGO_HEIGHT);
  const onBanner = textOn(colors.banner);
  return (
    <Html lang="en">
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light only" />
        <meta name="supported-color-schemes" content="light only" />
      </Head>
      <Preview>{document.preview}</Preview>
      <Body
        style={{
          backgroundColor: colors.page,
          margin: 0,
          padding: '32px 12px',
          fontFamily: EMAIL_FONT_STACK,
        }}
      >
        <Container
          style={{
            maxWidth: `${EMAIL_WIDTH}px`,
            width: '100%',
            margin: '0 auto',
            backgroundColor: C.surface,
            borderRadius: '16px',
            overflow: 'hidden',
          }}
        >
          <Section style={{ backgroundColor: colors.header, padding: '22px 32px' }}>
            <Img
              src={headerLogo}
              width={logo.width}
              height={logo.height}
              alt={brand.productName}
              style={{
                display: 'block',
                color: textOn(colors.header).strong,
                fontSize: '22px',
                fontWeight: 700,
              }}
            />
          </Section>
          {brand.showBanner ? (
            <Section>
              <Img
                src={brand.bannerUrl}
                width={EMAIL_WIDTH}
                height={BANNER_HEIGHT}
                alt=""
                style={{ display: 'block', width: '100%', height: 'auto', border: 0 }}
              />
            </Section>
          ) : null}
          <Section style={{ backgroundColor: colors.banner, padding: '28px 32px 26px' }}>
            {document.eyebrow ? (
              <Text style={{ margin: '0 0 14px' }}>
                <span
                  style={{
                    display: 'inline-block',
                    backgroundColor: colors.accent,
                    color: textOn(colors.accent).strong,
                    borderRadius: '6px',
                    padding: '5px 10px',
                    fontSize: '11px',
                    lineHeight: '14px',
                    fontWeight: 700,
                    letterSpacing: '1px',
                    textTransform: 'uppercase',
                  }}
                >
                  {document.eyebrow}
                </span>
              </Text>
            ) : null}
            <Heading
              as="h1"
              style={{
                margin: 0,
                color: onBanner.strong,
                fontSize: '26px',
                lineHeight: '34px',
                fontWeight: 800,
                letterSpacing: '-0.3px',
              }}
            >
              {document.heading}
            </Heading>
          </Section>
          <Section style={{ padding: '28px 32px 4px' }}>
            {document.blocks.map((block, index) => (
              <BlockView key={index} block={block} accent={colors.accent} />
            ))}
          </Section>
          <HelpCard brand={brand} />
          <Footer brand={brand} reason={document.reason} />
        </Container>
      </Body>
    </Html>
  );
}

function BlockView({ block, accent }: { readonly block: EmailBlock; readonly accent: string }) {
  switch (block.type) {
    case 'paragraph':
      return <Text style={paragraph}>{block.text}</Text>;
    case 'note':
      return <Text style={note}>{block.text}</Text>;
    case 'code':
      return <CodeBox code={block.code} accent={accent} />;
    case 'button':
      return <PrimaryButton href={block.href} label={block.label} accent={accent} />;
    case 'details':
      return <DetailList rows={block.rows} />;
    case 'notice':
      return <Notice title={block.title} text={block.text} />;
    case 'quote':
      return <Quote text={block.text} accent={accent} />;
    case 'update':
      return <Update block={block} accent={accent} />;
  }
}

const paragraph: CSSProperties = {
  margin: '0 0 16px',
  color: C.textPrimary,
  fontSize: '16px',
  lineHeight: '26px',
  whiteSpace: 'pre-line',
};

const note: CSSProperties = {
  margin: '0 0 16px',
  color: C.textSecondary,
  fontSize: '14px',
  lineHeight: '22px',
  whiteSpace: 'pre-line',
};

function AccentButton({
  href,
  label,
  accent,
}: {
  readonly href: string;
  readonly label: string;
  readonly accent: string;
}) {
  return (
    <Button
      href={href}
      style={{
        backgroundColor: accent,
        color: textOn(accent).strong,
        borderRadius: '10px',
        padding: '13px 24px',
        fontSize: '16px',
        fontWeight: 700,
        textDecoration: 'none',
        display: 'inline-block',
        whiteSpace: 'nowrap',
      }}
    >
      {label}
    </Button>
  );
}

/** Primary call to action, with the raw link underneath for clients that block buttons. */
function PrimaryButton({
  href,
  label,
  accent,
}: {
  readonly href: string;
  readonly label: string;
  readonly accent: string;
}) {
  return (
    <Section style={{ margin: '4px 0 24px' }}>
      <AccentButton href={href} label={label} accent={accent} />
      <Text
        style={{ margin: '14px 0 0', color: C.textTertiary, fontSize: '13px', lineHeight: '20px' }}
      >
        If the button doesn’t work, copy this link into your browser:
        <br />
        <Link href={href} style={{ color: accent, wordBreak: 'break-all' }}>
          {href}
        </Link>
      </Text>
    </Section>
  );
}

/** Large, spaced one-time code that is easy to read and copy. */
function CodeBox({ code, accent }: { readonly code: string; readonly accent: string }) {
  return (
    <Section
      style={{
        backgroundColor: tint(accent, 0.92),
        border: `2px dashed ${tint(accent, 0.55)}`,
        borderRadius: '12px',
        padding: '18px 12px',
        margin: '4px 0 24px',
        textAlign: 'center',
      }}
    >
      <Text
        style={{
          margin: 0,
          color: C.textPrimary,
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

/** Label and value rows, for alerts. */
function DetailList({ rows }: { readonly rows: readonly (readonly [string, string])[] }) {
  return (
    <Section
      style={{
        backgroundColor: C.muted,
        border: `1px solid ${C.border}`,
        borderRadius: '12px',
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
function Notice({ title, text }: { readonly title: string; readonly text: string }) {
  return (
    <Section
      style={{
        backgroundColor: C.warningSoft,
        border: `1px solid ${C.warningBorder}`,
        borderRadius: '12px',
        padding: '14px 18px',
        margin: '0 0 20px',
      }}
    >
      <Text style={{ margin: 0, color: C.textPrimary, fontSize: '14px', lineHeight: '22px' }}>
        {title ? <strong>{title} </strong> : null}
        {text}
      </Text>
    </Section>
  );
}

/** One digest entry: a bold title, what happened and a link to open it. */
function Update({
  block,
  accent,
}: {
  readonly block: Extract<EmailBlock, { type: 'update' }>;
  readonly accent: string;
}) {
  return (
    <Section
      style={{
        backgroundColor: C.muted,
        border: `1px solid ${C.border}`,
        borderRadius: '12px',
        padding: '14px 18px',
        margin: '0 0 12px',
      }}
    >
      <Text style={{ margin: 0, color: C.textPrimary, fontSize: '15px', lineHeight: '22px' }}>
        <strong>{block.title}</strong>
      </Text>
      <Text
        style={{
          margin: '4px 0 8px',
          color: C.textSecondary,
          fontSize: '14px',
          lineHeight: '22px',
        }}
      >
        {block.text}
      </Text>
      <Link href={block.href} style={{ color: accent, fontSize: '14px', fontWeight: 600 }}>
        {block.linkLabel}
      </Link>
    </Section>
  );
}

/** A message written by the team, quoted. */
function Quote({ text, accent }: { readonly text: string; readonly accent: string }) {
  return (
    <Section
      style={{
        borderLeft: `4px solid ${accent}`,
        backgroundColor: C.muted,
        borderRadius: '0 12px 12px 0',
        padding: '14px 18px',
        margin: '0 0 20px',
      }}
    >
      <Text
        style={{
          margin: 0,
          color: C.textPrimary,
          fontSize: '15px',
          lineHeight: '24px',
          whiteSpace: 'pre-line',
        }}
      >
        {text}
      </Text>
    </Section>
  );
}

function HelpCard({ brand }: { readonly brand: EmailBrand }) {
  const { contact, colors } = brand;
  const hasAnything =
    contact.heading || contact.phone || contact.supportEmail || contact.buttonLabel;
  if (!hasAnything) return null;
  const line: CSSProperties = {
    margin: '0 0 4px',
    color: C.textSecondary,
    fontSize: '14px',
    lineHeight: '22px',
  };
  const link: CSSProperties = { color: colors.accent, fontWeight: 600, textDecoration: 'none' };
  return (
    <Section style={{ padding: '8px 32px 32px' }}>
      <Section
        style={{
          backgroundColor: tint(colors.accent, 0.93),
          border: `1px solid ${tint(colors.accent, 0.75)}`,
          borderRadius: '14px',
          padding: '20px 22px',
        }}
      >
        {contact.heading ? (
          <Text
            style={{
              margin: '0 0 6px',
              color: C.textPrimary,
              fontSize: '17px',
              lineHeight: '24px',
              fontWeight: 700,
            }}
          >
            {contact.heading}
          </Text>
        ) : null}
        {contact.phone ? (
          <Text style={line}>
            {contact.phoneLabel ? `${contact.phoneLabel}: ` : ''}
            <Link href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} style={link}>
              {contact.phone}
            </Link>
          </Text>
        ) : null}
        {contact.supportEmail ? (
          <Text style={line}>
            <Link href={`mailto:${contact.supportEmail}`} style={link}>
              {contact.supportEmail}
            </Link>
          </Text>
        ) : null}
        {contact.buttonLabel && contact.buttonUrl ? (
          <Section style={{ marginTop: '14px' }}>
            <AccentButton
              href={contact.buttonUrl}
              label={contact.buttonLabel}
              accent={colors.accent}
            />
          </Section>
        ) : null}
      </Section>
    </Section>
  );
}

function Footer({ brand, reason }: { readonly brand: EmailBrand; readonly reason: string }) {
  const { colors } = brand;
  const dark = isDark(colors.footer);
  const ink = textOn(colors.footer);
  const logo = scaledLogo(brand, FOOTER_LOGO_HEIGHT);
  const small: CSSProperties = {
    margin: '0 0 6px',
    color: ink.soft,
    fontSize: '12px',
    lineHeight: '18px',
  };
  const iconSet = dark ? 'on-dark' : 'on-light';
  return (
    <Section style={{ backgroundColor: colors.footer, padding: '28px 32px' }}>
      <Img
        src={dark ? brand.logoOnDarkUrl : brand.logoUrl}
        width={logo.width}
        height={logo.height}
        alt={brand.productName}
        style={{ display: 'block', margin: '0 0 18px', color: ink.strong, fontWeight: 700 }}
      />
      {brand.socials.length > 0 ? (
        <Text style={{ margin: '0 0 18px', lineHeight: `${SOCIAL_SIZE}px` }}>
          {brand.socials.map((social) => (
            <Link
              key={social.platform}
              href={social.url}
              style={{ display: 'inline-block', marginRight: '10px' }}
            >
              <Img
                src={`${brand.assetsUrl}/email/social/${iconSet}/${social.platform}.png`}
                width={SOCIAL_SIZE}
                height={SOCIAL_SIZE}
                alt={SOCIAL_LABELS[social.platform]}
                style={{ display: 'inline-block', border: 0 }}
              />
            </Link>
          ))}
        </Text>
      ) : null}
      {reason ? <Text style={small}>{reason}</Text> : null}
      {brand.footerText ? <Text style={small}>{brand.footerText}</Text> : null}
      <Text style={{ ...small, margin: 0 }}>
        © {new Date().getUTCFullYear()} {brand.productName}
      </Text>
    </Section>
  );
}

/** The plain-text version, from the same words and blocks as the HTML. */
export function documentText(brand: EmailBrand, document: EmailDocument): string {
  const parts: string[] = [document.heading];
  // The inbox summary opens the text when the body doesn't already say it
  // (for example "Your StudiPod verification code is 482913.").
  const said = document.blocks.map((block) => ('text' in block ? block.text : '')).join('\n');
  if (
    document.preview &&
    document.preview !== document.heading &&
    !said.includes(document.preview)
  ) {
    parts.push(document.preview);
  }
  for (const block of document.blocks) {
    switch (block.type) {
      case 'paragraph':
      case 'note':
        parts.push(block.text);
        break;
      case 'code':
        parts.push(block.code);
        break;
      case 'button':
        parts.push(`${block.label}: ${block.href}`);
        break;
      case 'details':
        parts.push(block.rows.map(([label, value]) => `${label}: ${value}`).join('\n'));
        break;
      case 'notice':
        parts.push(block.title ? `${block.title} ${block.text}` : block.text);
        break;
      case 'quote':
        parts.push(`“${block.text}”`);
        break;
      case 'update':
        parts.push(`${block.title}\n${block.text}\n${block.linkLabel}: ${block.href}`);
        break;
    }
  }
  const { contact } = brand;
  const help = [
    contact.heading,
    contact.phone ? `${contact.phoneLabel ? `${contact.phoneLabel}: ` : ''}${contact.phone}` : '',
    contact.supportEmail,
    contact.buttonLabel && contact.buttonUrl ? `${contact.buttonLabel}: ${contact.buttonUrl}` : '',
  ].filter(Boolean);
  if (help.length > 0) parts.push(help.join('\n'));
  if (brand.socials.length > 0) {
    parts.push(brand.socials.map((s) => `${SOCIAL_LABELS[s.platform]}: ${s.url}`).join('\n'));
  }
  const footer = [document.reason, brand.footerText].filter(Boolean);
  if (footer.length > 0) parts.push(footer.join('\n'));
  return parts.join('\n\n');
}
