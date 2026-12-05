import type { Metadata } from 'next';

import { UserProfilePage } from '@/features/user-management/components/profile/user-profile-page';

export const metadata: Metadata = { title: 'User profile' };

export default async function UserProfileRoute({ params }: PageProps<'/users/[id]'>) {
  const { id } = await params;
  return <UserProfilePage id={id} />;
}
