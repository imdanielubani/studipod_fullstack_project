import type { Metadata } from 'next';

import { RolesPage } from '@/features/role-management/components/roles-page';

export const metadata: Metadata = { title: 'Roles & permissions' };

export default function RolesPermissionsPage() {
  return <RolesPage />;
}
