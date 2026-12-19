import type { Metadata } from 'next';

import { AdministratorsPage } from '@/features/administrator-management/components/list/administrators-page';

export const metadata: Metadata = { title: 'Admin users' };

export default function AdminUsersPage() {
  return <AdministratorsPage />;
}
