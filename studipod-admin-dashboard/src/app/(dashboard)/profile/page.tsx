import type { Metadata } from 'next';

import { ProfilePage } from '@/features/account/components/profile-page';

export const metadata: Metadata = { title: 'My profile' };

export default function MyProfilePage() {
  return <ProfilePage />;
}
