import type { Metadata } from 'next';

import { GroupsPage } from '@/features/group-management/components/list/groups-page';

export const metadata: Metadata = { title: 'Study groups' };

export default function StudyGroupsPage() {
  return <GroupsPage />;
}
