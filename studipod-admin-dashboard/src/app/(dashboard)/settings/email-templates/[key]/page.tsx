import type { Metadata } from 'next';

import { TemplateEditorPage } from '@/features/email-settings/components/template-editor-page';

export const metadata: Metadata = { title: 'Edit email' };

export default async function EmailTemplateRoute({
  params,
}: PageProps<'/settings/email-templates/[key]'>) {
  const { key } = await params;
  return <TemplateEditorPage templateKey={decodeURIComponent(key)} />;
}
