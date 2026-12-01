import { PageTransition } from '@/components/motion/page-transition';
import { FindingPartnersView } from '@/features/onboarding/components/finish/finding-partners-view';

export default function FindingPartnersPage() {
  return (
    <PageTransition>
      <FindingPartnersView />
    </PageTransition>
  );
}
