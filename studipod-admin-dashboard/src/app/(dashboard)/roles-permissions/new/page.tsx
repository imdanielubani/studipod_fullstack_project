import type { Metadata } from 'next';

import { NewRolePage } from '@/features/role-management/components/role-editor-page';

export const metadata: Metadata = { title: 'New role' };

export default function NewRoleRoute() {
  return <NewRolePage />;
}
