import { PartnersSkeleton } from '@/features/matching/components/discover/discover-states';

/** While Find partners loads, the shell stays and card skeletons fill the page. */
export default function PartnersLoading() {
  return <PartnersSkeleton />;
}
