import type { Metadata } from 'next';

import { UsersPage } from '@/features/user-management/components/list/users-page';

export const metadata: Metadata = { title: 'All users' };

export default function AllUsersPage() {
  return <UsersPage />;
}
