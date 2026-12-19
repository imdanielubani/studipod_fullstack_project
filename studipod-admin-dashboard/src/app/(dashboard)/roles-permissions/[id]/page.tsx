import type { Metadata } from 'next';

import { RoleEditorPage } from '@/features/role-management/components/role-editor-page';

export const metadata: Metadata = { title: 'Role' };

export default async function RoleRoute({ params }: PageProps<'/roles-permissions/[id]'>) {
  const { id } = await params;
  return <RoleEditorPage id={id} />;
}
