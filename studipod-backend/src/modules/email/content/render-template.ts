import { render } from '@react-email/components';
import { createElement } from 'react';
import type { EmailBrand } from '../templates/brand';
import { documentText, EmailLayout, type EmailDocument } from '../templates/email-layout';
import type { Copy, TemplateData, TemplateDefinition } from './template-definition';
import { fillCopy } from './template-registry';

/** A rendered email: what is sent, and what previews show. */
export interface RenderedEmail {
  readonly subject: string;
  readonly previewText: string;
  readonly html: string;
  readonly text: string;
}

/**
 * Fills the wording's placeholders with the data, builds the blocks and renders
 * the HTML and plain text. React escapes every value, so names and addresses
 * can't inject markup.
 */
export async function renderTemplate(
  template: TemplateDefinition,
  copy: Copy,
  brand: EmailBrand,
  data: TemplateData,
): Promise<RenderedEmail> {
  const built = template.build(fillCopy(copy, data), data);
  const document: EmailDocument = {
    preview: built.preview,
    eyebrow: built.eyebrow,
    heading: built.heading,
    blocks: built.blocks,
    reason: built.reason,
  };
  return {
    subject: built.subject,
    previewText: built.preview,
    html: await render(createElement(EmailLayout, { brand, document })),
    text: documentText(brand, document),
  };
}
